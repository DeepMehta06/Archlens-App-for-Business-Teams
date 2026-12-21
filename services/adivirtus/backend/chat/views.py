from rest_framework import viewsets, status
from rest_framework.decorators import action, parser_classes
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.http import StreamingHttpResponse
from django.utils import timezone
from .models import ChatSession, ChatMessage
from .serializers import ChatSessionSerializer, ChatSessionListSerializer, ChatMessageSerializer
from .services import AthenRAGService
import json
import asyncio
import uuid
from asgiref.sync import sync_to_async, async_to_sync
from supabase import create_client
from django.conf import settings
import logging
import openai

# Initialize Supabase client and logger
supabase = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)
logger = logging.getLogger(__name__)

# Helper to ensure session exists in Supabase
def ensure_session_in_supabase(session):
    try:
        # Check if session exists in Supabase
        result = supabase.table('chat_sessions').select('id').eq('id', str(session.id)).execute()
        if not result.data:
            # Insert session if not present
            supabase.table('chat_sessions').insert({
                'id': str(session.id),
                'user_id': str(session.user_id),
                'title': session.title,
                'created_at': session.created_at.isoformat(),
                'updated_at': session.updated_at.isoformat(),
            }).execute()
    except Exception as e:
        logger.error(f"Failed to ensure chat session in Supabase: {e}")

class ChatSessionViewSet(viewsets.ModelViewSet):
    serializer_class = ChatSessionSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        return ChatSession.objects.filter(user_id=self.request.user.username)
    
    def get_serializer_class(self):
        if self.action == 'list':
            return ChatSessionListSerializer
        return ChatSessionSerializer
    
    def perform_create(self, serializer):
        session = serializer.save(user_id=self.request.user.username)
        # Store session in Supabase
        try:
            supabase.table('chat_sessions').insert({
                'id': str(session.id),
                'user_id': str(session.user_id),
                'title': session.title,
                'created_at': session.created_at.isoformat(),
                'updated_at': session.updated_at.isoformat(),
            }).execute()
        except Exception as e:
            logger.error(f"Failed to insert chat session into Supabase: {e}")
    
    @action(detail=True, methods=['get'])
    def messages(self, request, pk=None):
        """Get messages for a specific chat session"""
        session = self.get_object()
        messages = ChatMessage.objects.filter(session_id=session.id).order_by('created_at')
        serializer = ChatMessageSerializer(messages, many=True)
        return Response(serializer.data)
    
    @action(detail=True, methods=['post'])
    def send_message(self, request, pk=None):
        """Send a message and get AI response"""
        session = self.get_object()
        user_message = request.data.get('message', '').strip()
        
        if not user_message:
            return Response({'error': 'Message cannot be empty'}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            ensure_session_in_supabase(session)
            # Save user message
            user_msg = ChatMessage.objects.create(
                session_id=session.id,
                user_id=request.user.username,
                role='user',
                content=user_message
            )
            # Store user message in Supabase
            try:
                supabase.table('chat_messages').insert({
                    'id': str(user_msg.id),
                    'session_id': str(user_msg.session_id),
                    'user_id': str(user_msg.user_id),
                    'role': user_msg.role,
                    'content': user_msg.content,
                    'metadata': user_msg.metadata,
                    'created_at': user_msg.created_at.isoformat(),
                }).execute()
            except Exception as e:
                logger.error(f"Failed to insert user message into Supabase: {e}")
            
            # Get chat history
            chat_history = list(ChatMessage.objects.filter(
                session_id=session.id
            ).order_by('created_at').values('role', 'content'))
            
            # Generate AI response
            rag_service = AthenRAGService()
            
            async def get_ai_response():
                return await rag_service.generate_response(
                    str(request.user.username),
                    user_message,
                    chat_history[:-1]  # Exclude the current message
                )
            
            ai_response = asyncio.run(get_ai_response())
            
            # Save AI response
            ai_msg = ChatMessage.objects.create(
                session_id=session.id,
                user_id=request.user.username,
                role='assistant',
                content=ai_response
            )
            # Store assistant message in Supabase
            try:
                supabase.table('chat_messages').insert({
                    'id': str(ai_msg.id),
                    'session_id': str(ai_msg.session_id),
                    'user_id': str(ai_msg.user_id),
                    'role': ai_msg.role,
                    'content': ai_msg.content,
                    'metadata': ai_msg.metadata,
                    'created_at': ai_msg.created_at.isoformat(),
                }).execute()
            except Exception as e:
                logger.error(f"Failed to insert assistant message into Supabase: {e}")
            
            # Update session timestamp
            session.updated_at = timezone.now()
            session.save()
            
            return Response({
                'user_message': ChatMessageSerializer(user_msg).data,
                'ai_response': ChatMessageSerializer(ai_msg).data
            })
            
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    
    @action(detail=True, methods=['post'], parser_classes=[MultiPartParser, FormParser])
    def upload_file(self, request, pk=None):
        """Upload a file to the chat session for RAG."""
        session = self.get_object()
        
        if 'file' not in request.FILES:
            return Response({'error': 'No file provided'}, status=status.HTTP_400_BAD_REQUEST)
        
        file = request.FILES['file']
        
        try:
            ensure_session_in_supabase(session)
            # Ensure we read the file from the beginning
            file.seek(0)
            document_content = file.read()

            rag_service = AthenRAGService()
            
            # This is an async function, we need to run it in a sync context
            text_content = async_to_sync(rag_service.add_document_to_rag)(
                user_id=str(request.user.username),
                document_content=document_content,
                file_name=file.name
            )

            # Generate a summary to confirm processing
            summary_message = async_to_sync(rag_service.summarize_document)(text_content)

            # Create a message to notify the user
            file_message = ChatMessage.objects.create(
                session_id=session.id,
                user_id=request.user.username,
                role='assistant',
                content=summary_message,
                metadata={'file_name': file.name, 'file_size': file.size}
            )
            # Store assistant file message in Supabase
            try:
                supabase.table('chat_messages').insert({
                    'id': str(file_message.id),
                    'session_id': str(file_message.session_id),
                    'user_id': str(file_message.user_id),
                    'role': file_message.role,
                    'content': file_message.content,
                    'metadata': file_message.metadata,
                    'created_at': file_message.created_at.isoformat(),
                }).execute()
            except Exception as e:
                logger.error(f"Failed to insert assistant file message into Supabase: {e}")

            # Update session timestamp
            session.updated_at = timezone.now()
            session.save()

            serializer = ChatMessageSerializer(file_message)
            return Response(serializer.data, status=status.HTTP_201_CREATED)

        except Exception as e:
            return Response({'error': f"Failed to process file: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    
    @action(detail=True, methods=['post'])
    def stream_message(self, request, pk=None):
        """Send a message and get streaming AI response"""
        session = self.get_object()
        user_message = request.data.get('message', '').strip()
        
        if not user_message:
            return Response({'error': 'Message cannot be empty'}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            ensure_session_in_supabase(session)
            # Save user message
            user_msg = ChatMessage.objects.create(
                session_id=session.id,
                user_id=request.user.username,
                role='user',
                content=user_message
            )
            # Store user message in Supabase
            try:
                supabase.table('chat_messages').insert({
                    'id': str(user_msg.id),
                    'session_id': str(user_msg.session_id),
                    'user_id': str(user_msg.user_id),
                    'role': user_msg.role,
                    'content': user_msg.content,
                    'metadata': user_msg.metadata,
                    'created_at': user_msg.created_at.isoformat(),
                }).execute()
            except Exception as e:
                logger.error(f"Failed to insert user message into Supabase (stream): {e}")
            
            # Get chat history
            chat_history = list(ChatMessage.objects.filter(
                session_id=session.id
            ).order_by('created_at').values('role', 'content'))
            
            def generate_stream():
                rag_service = AthenRAGService()
                full_response = ""
                
                async def stream_response():
                    nonlocal full_response
                    async for chunk in rag_service.generate_streaming_response(
                        str(request.user.username),
                        user_message,
                        chat_history[:-1]  # Exclude the current message
                    ):
                        full_response += chunk
                        yield f"data: {json.dumps({'chunk': chunk})}\n\n"
                
                # Run the async generator
                loop = asyncio.new_event_loop()
                asyncio.set_event_loop(loop)
                
                try:
                    async_gen = stream_response()
                    while True:
                        try:
                            chunk = loop.run_until_complete(async_gen.__anext__())
                            yield chunk
                        except StopAsyncIteration:
                            break
                finally:
                    # Save the complete AI response
                    ai_msg = ChatMessage.objects.create(
                        session_id=session.id,
                        user_id=request.user.username,
                        role='assistant',
                        content=full_response
                    )
                    # Store assistant message in Supabase
                    try:
                        supabase.table('chat_messages').insert({
                            'id': str(ai_msg.id),
                            'session_id': str(ai_msg.session_id),
                            'user_id': str(ai_msg.user_id),
                            'role': ai_msg.role,
                            'content': ai_msg.content,
                            'metadata': ai_msg.metadata,
                            'created_at': ai_msg.created_at.isoformat(),
                        }).execute()
                    except Exception as e:
                        logger.error(f"Failed to insert assistant message into Supabase (stream): {e}")
                    
                    # Update session timestamp
                    session.updated_at = timezone.now()
                    session.save()
                    
                    yield f"data: {json.dumps({'done': True})}\n\n"
                    loop.close()
            
            response = StreamingHttpResponse(
                generate_stream(),
                content_type='text/event-stream'
            )
            response['Cache-Control'] = 'no-cache'
            response['Access-Control-Allow-Origin'] = '*'
            return response
            
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=['post'])
    def auto_title(self, request, pk=None):
        """Auto-generate a session title using OpenAI based on the session's messages."""
        session = self.get_object()
        try:
            # Gather all messages for the session
            messages = ChatMessage.objects.filter(session_id=session.id).order_by('created_at')
            if not messages.exists():
                return Response({'error': 'No messages in session.'}, status=status.HTTP_400_BAD_REQUEST)
            # Concatenate all messages for context
            chat_text = "\n".join([f"{msg.role}: {msg.content}" for msg in messages])
            # Build prompt for OpenAI
            prompt = f"""Given the following conversation, generate a concise, descriptive, and engaging 1-line title (max 8 words) that summarizes the main topic or purpose of the chat. Do not use generic titles like 'New Chat'.\n\nConversation:\n{chat_text}\n\nTitle:"""
            openai_api_key = settings.OPENAI_API_KEY
            openai_client = openai.OpenAI(api_key=openai_api_key)
            response = openai_client.chat.completions.create(
                model="gpt-4o-mini-2024-07-18",
                messages=[{"role": "system", "content": prompt}],
                max_tokens=16,
                temperature=0.4,
            )
            new_title = response.choices[0].message.content.strip().replace('"', '')
            # Update session in Django
            session.title = new_title
            session.save()
            # Update session in Supabase
            try:
                supabase.table('chat_sessions').update({'title': new_title}).eq('id', str(session.id)).execute()
            except Exception as e:
                logger.error(f"Failed to update session title in Supabase: {e}")
            return Response({'title': new_title})
        except Exception as e:
            logger.error(f"Auto-title generation failed: {e}")
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

class ChatMessageViewSet(viewsets.ModelViewSet):
    serializer_class = ChatMessageSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        return ChatMessage.objects.filter(user_id=self.request.user.username) 
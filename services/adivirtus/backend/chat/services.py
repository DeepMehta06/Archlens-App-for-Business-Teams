import json
import openai
from django.conf import settings
from supabase import create_client, Client
from typing import Dict, List, Any, Optional
import logging
from langchain.text_splitter import RecursiveCharacterTextSplitter
import io
import PyPDF2

logger = logging.getLogger(__name__)

class AthenRAGService:
    def __init__(self):
        self.openai_client = openai.OpenAI(api_key=settings.OPENAI_API_KEY)
        self.supabase: Client = create_client(
            settings.SUPABASE_URL,
            settings.SUPABASE_SERVICE_KEY
        )
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            length_function=len,
        )
    
    async def rewrite_query_for_retrieval(self, message: str, chat_history: List[Dict[str, str]]) -> str:
        """
        Uses an LLM to rewrite the user's message into a better standalone query
        for vector database retrieval.
        """
        if not chat_history:
            return message

        prompt = f"""Given the following conversation history and a final user question, rewrite the user question to be a standalone question that can be used to query a vector database.

Conversation History:
{json.dumps(chat_history, indent=2)}

Final User Question: "{message}"

Rewritten Standalone Question:"""

        try:
            response = self.openai_client.chat.completions.create(
                model="gpt-4o-mini-2024-07-18",
                messages=[{"role": "system", "content": prompt}],
                max_tokens=100,
                temperature=0.0,
            )
            rewritten_query = response.choices[0].message.content.strip()
            logger.info(f"Original query: '{message}'. Rewritten query: '{rewritten_query}'")
            return rewritten_query
        except Exception as e:
            logger.error(f"Error rewriting query for retrieval: {str(e)}")
            return message

    async def summarize_document(self, content: str) -> str:
        """Uses an LLM to generate a summary of the document."""
        prompt = f"""Please provide a brief, one-paragraph summary of the following document content:

--- Start of Document ---
{content[:4000]}
--- End of Document ---

Summary:"""
        try:
            response = self.openai_client.chat.completions.create(
                model="gpt-4o-mini-2024-07-18",
                messages=[{"role": "system", "content": prompt}],
                max_tokens=500,
                temperature=0.2,
            )
            summary = response.choices[0].message.content.strip()
            return f"I've read your document, '{summary}' Now you can ask me any questions about it."
        except Exception as e:
            logger.error(f"Error summarizing document: {str(e)}")
            return "I was able to read the document, but couldn't generate a summary. Please ask me questions about it directly."

    async def add_document_to_rag(self, user_id: str, document_content: bytes, file_name: str) -> str:
        """Process and store a document for RAG. Returns the extracted text content."""
        try:
            text_content = ""
            if file_name.lower().endswith('.pdf'):
                pdf_file = io.BytesIO(document_content)
                reader = PyPDF2.PdfReader(pdf_file)
                for page in reader.pages:
                    text_content += page.extract_text() or ""
            else:
                # Assume it's a text-based file
                try:
                    text_content = document_content.decode('utf-8')
                except UnicodeDecodeError:
                    raise ValueError(f"Unsupported file type or encoding for: {file_name}")

            if not text_content.strip():
                raise ValueError(f"No text could be extracted from {file_name}")

            # Decode and split the document
            chunks = self.text_splitter.split_text(text_content)

            # Generate embeddings for each chunk
            response = self.openai_client.embeddings.create(
                input=chunks,
                model="text-embedding-3-small"
            )
            embeddings = [embedding.embedding for embedding in response.data]

            # Prepare data for Supabase
            documents_to_store = []
            for i, chunk in enumerate(chunks):
                documents_to_store.append({
                    'user_id': user_id,
                    'file_name': file_name,
                    'content': chunk,
                    'embedding': embeddings[i]
                })

            # Store in Supabase
            self.supabase.table('rag_documents').insert(documents_to_store).execute()

            return text_content
        except Exception as e:
            logger.error(f"Error adding document to RAG: {str(e)}")
            raise e

    def search_rag_documents(self, user_id: str, query: str, top_k: int = 5) -> List[str]:
        """Search for relevant document chunks for the user."""
        try:
            # Generate embedding for the query
            response = self.openai_client.embeddings.create(
                input=[query],
                model="text-embedding-3-small"
            )
            query_embedding = response.data[0].embedding

            # Search for similar documents in Supabase
            results = self.supabase.rpc('match_rag_documents', {
                'query_embedding': query_embedding,
                'match_threshold': 0.1,  # Lowered for debugging
                'match_count': top_k,
                'p_user_id': user_id
            }).execute()

            if results.data:
                return [item['content'] for item in results.data]
            
            return []
        except Exception as e:
            logger.error(f"Critical Error searching RAG documents: {str(e)}")
            # Re-raise the exception to make the error visible upstream
            raise e

    def get_user_context(self, user_id: str) -> Dict[str, Any]:
        """Retrieve user's learning profile and skill matrix from Supabase"""
        context = {
            'learning_style': None,
            'skill_matrix': None,
            'gap_analysis': None
        }
        
        try:
            # Get LSA results (learning style analysis)
            lsa_response = self.supabase.table('lsa_result').select('*').eq('user_id', user_id).execute()
            if lsa_response.data:
                lsa_data = lsa_response.data[0]
                if 'summary' in lsa_data.get('jsonb', {}):
                    context['learning_style'] = lsa_data['jsonb']['summary']
                elif 'learning_style_summary' in lsa_data.get('jsonb', {}):
                    context['learning_style'] = lsa_data['jsonb']['learning_style_summary']
            
            # Get baseline skill matrix
            skill_response = self.supabase.table('baseline_skill_matrix').select('*').eq('user_id', user_id).execute()
            if skill_response.data:
                skill_data = skill_response.data[0]
                context['skill_matrix'] = skill_data.get('skill_matrix', {})
            
            # Get gap analysis dashboard
            gap_response = self.supabase.table('baseline_skill_matrix').select('gap_analysis_dashboard').eq('user_id', user_id).execute()
            if gap_response.data:
                gap_data = gap_response.data[0]
                context['gap_analysis'] = gap_data.get('jsonb', {})
                context['gap_analysis'] = gap_data.get('gap_analysis_dashboard', {})

                
        except Exception as e:
            logger.error(f"Error retrieving user context: {str(e)}")
        
        return context
    
    def build_system_prompt(self, user_context: Dict[str, Any], rag_context: Optional[List[str]] = None) -> str:
        """Build system prompt with user context"""
        base_prompt = """You are Athen, an AI assistant. Your goal is to help users by answering questions and providing personalized learning recommendations.

You have two main sources of information:
1.  **Uploaded Documents**: Content provided by the user for analysis.
2.  **User Profile**: The user's learning styles, skills, and career goals.

When a user asks a question, follow these steps:
1.  First, check if the `--- Start of Document Context ---` section below contains relevant information. If it does, use that information as your primary source to answer the question.
2.  If the document context is not relevant, use the `--- Start of User Profile Context ---` to provide a personalized response.
3.  If neither context is relevant, answer as a general AI assistant."""

        if rag_context:
            base_prompt += "\n\n--- Start of Document Context ---\n"
            base_prompt += "\n\n".join(rag_context)
            base_prompt += "\n--- End of Document Context ---\n"

        if user_context.get('learning_style') or user_context.get('skill_matrix') or user_context.get('gap_analysis'):
            base_prompt += "\n\n--- Start of User Profile Context ---\n"
            if user_context.get('learning_style'):
                base_prompt += f"\n\nUser's Learning Style Profile:\n{json.dumps(user_context['learning_style'], indent=2)}"
            if user_context.get('skill_matrix'):
                base_prompt += f"\n\nUser's Skill Matrix:\n{json.dumps(user_context['skill_matrix'], indent=2)}"
            if user_context.get('gap_analysis'):
                base_prompt += f"\n\nUser's Gap Analysis:\n{json.dumps(user_context['gap_analysis'], indent=2)}"
            base_prompt += "\n--- End of User Profile Context ---\n"
        
        base_prompt += "\nBe conversational and supportive in your responses."
        
        return base_prompt
    
    async def generate_response(self, user_id: str, message: str, chat_history: List[Dict[str, str]]) -> str:
        """Generate AI response using OpenAI with user context"""
        try:
            # Rewrite query for better retrieval
            rewritten_query = await self.rewrite_query_for_retrieval(message, chat_history)

            # Get user context
            user_context = self.get_user_context(user_id)
            rag_context = self.search_rag_documents(user_id, rewritten_query)
            system_prompt = self.build_system_prompt(user_context, rag_context)
            
            # Build messages for OpenAI
            messages = [{"role": "system", "content": system_prompt}]
            
            # Add chat history
            for msg in chat_history[-10:]:  # Last 10 messages for context
                messages.append({
                    "role": msg["role"],
                    "content": msg["content"]
                })
            
            # Add current message
            messages.append({"role": "user", "content": message})
            
            # Generate response
            response = self.openai_client.chat.completions.create(
                model="gpt-4o-mini-2024-07-18",
                messages=messages,
                max_tokens=1000,
                temperature=0.7,
                stream=False
            )
            
            return response.choices[0].message.content
            
        except Exception as e:
            logger.error(f"Error generating AI response: {str(e)}")
            if "relation" in str(e) or "function" in str(e):
                 return "I'm having trouble searching the document you uploaded. Please ensure the database is set up correctly with the `rag_documents` table and `match_rag_documents` function. The technical error is: " + str(e)
            return "I apologize, but I'm having trouble processing your request right now. Please try again."
    
    async def generate_streaming_response(self, user_id: str, message: str, chat_history: List[Dict[str, str]]):
        """Generate streaming AI response using OpenAI with user context"""
        try:
            # Rewrite query for better retrieval
            rewritten_query = await self.rewrite_query_for_retrieval(message, chat_history)

            # Get user context
            user_context = self.get_user_context(user_id)
            rag_context = self.search_rag_documents(user_id, rewritten_query)
            system_prompt = self.build_system_prompt(user_context, rag_context)
            
            # Build messages for OpenAI
            messages = [{"role": "system", "content": system_prompt}]
            
            # Add chat history
            for msg in chat_history[-10:]:  # Last 10 messages for context
                messages.append({
                    "role": msg["role"],
                    "content": msg["content"]
                })
            
            # Add current message
            messages.append({"role": "user", "content": message})
            
            # Generate streaming response
            stream = self.openai_client.chat.completions.create(
                model="gpt-4o-mini-2024-07-18",
                messages=messages,
                max_tokens=1000,
                temperature=0.7,
                stream=True
            )
            
            for chunk in stream:
                if chunk.choices[0].delta.content is not None:
                    yield chunk.choices[0].delta.content
                    
        except Exception as e:
            logger.error(f"Error generating streaming AI response: {str(e)}")
            if "relation" in str(e) or "function" in str(e):
                 yield "I'm having trouble searching the document you uploaded. Please ensure the database is set up correctly with the `rag_documents` table and `match_rag_documents` function. The technical error is: " + str(e)
            else:
                yield "I apologize, but I'm having trouble processing your request right now. Please try again." 
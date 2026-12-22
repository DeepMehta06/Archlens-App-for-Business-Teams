from rest_framework import serializers
from .models import ChatSession, ChatMessage

class ChatMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatMessage
        fields = ['id', 'session_id', 'user_id', 'role', 'content', 'metadata', 'created_at']
        read_only_fields = ['id', 'created_at']

class ChatSessionSerializer(serializers.ModelSerializer):
    messages = ChatMessageSerializer(many=True, read_only=True)
    message_count = serializers.SerializerMethodField()
    last_message_at = serializers.SerializerMethodField()

    class Meta:
        model = ChatSession
        fields = ['id', 'user_id', 'title', 'created_at', 'updated_at', 'messages', 'message_count', 'last_message_at']
        read_only_fields = ['id', 'user_id', 'created_at', 'updated_at']

    def get_message_count(self, obj):
        return ChatMessage.objects.filter(session_id=obj.id).count()

    def get_last_message_at(self, obj):
        last_message = ChatMessage.objects.filter(session_id=obj.id).order_by('-created_at').first()
        return last_message.created_at if last_message else obj.created_at

class ChatSessionListSerializer(serializers.ModelSerializer):
    message_count = serializers.SerializerMethodField()
    last_message_at = serializers.SerializerMethodField()
    last_message_preview = serializers.SerializerMethodField()

    class Meta:
        model = ChatSession
        fields = ['id', 'title', 'created_at', 'updated_at', 'message_count', 'last_message_at', 'last_message_preview']

    def get_message_count(self, obj):
        return ChatMessage.objects.filter(session_id=obj.id).count()

    def get_last_message_at(self, obj):
        last_message = ChatMessage.objects.filter(session_id=obj.id).order_by('-created_at').first()
        return last_message.created_at if last_message else obj.created_at

    def get_last_message_preview(self, obj):
        last_message = ChatMessage.objects.filter(session_id=obj.id).order_by('-created_at').first()
        if last_message:
            return last_message.content[:100] + "..." if len(last_message.content) > 100 else last_message.content
        return "New chat" 
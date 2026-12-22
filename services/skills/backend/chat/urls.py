from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ChatSessionViewSet, ChatMessageViewSet

router = DefaultRouter()
router.register(r'sessions', ChatSessionViewSet, basename='chat-sessions')
router.register(r'messages', ChatMessageViewSet, basename='chat-messages')

urlpatterns = [
    path('api/chat/', include(router.urls)),
] 
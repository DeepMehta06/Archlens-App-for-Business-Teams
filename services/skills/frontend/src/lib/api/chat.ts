import { ChatSession, ChatMessage } from '@/types/chat';
import { createClient } from '@/utils/supabase/client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export class ChatAPI {
  private static async getAuthHeaders() {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session?.access_token) {
      throw new Error('No authentication token available');
    }
    
    return {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    };
  }

  static async getSessions(): Promise<ChatSession[]> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/api/chat/sessions/`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch sessions: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching sessions:', error);
      throw error;
    }
  }

  static async getSession(sessionId: string): Promise<ChatSession> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/api/chat/sessions/${sessionId}/`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch session: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching session:', error);
      throw error;
    }
  }

  static async createSession(title: string = 'New Chat'): Promise<ChatSession> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/api/chat/sessions/`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title }),
      });

      if (!response.ok) {
        throw new Error(`Failed to create session: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error creating session:', error);
      throw error;
    }
  }

  static async deleteSession(sessionId: string): Promise<void> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/api/chat/sessions/${sessionId}/`, {
        method: 'DELETE',
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to delete session: ${response.statusText}`);
      }
    } catch (error) {
      console.error('Error deleting session:', error);
      throw error;
    }
  }

  static async updateSession(sessionId: string, title: string): Promise<ChatSession> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/api/chat/sessions/${sessionId}/`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ title }),
      });

      if (!response.ok) {
        throw new Error(`Failed to update session: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error updating session:', error);
      throw error;
    }
  }

  static async getMessages(sessionId: string): Promise<ChatMessage[]> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/api/chat/sessions/${sessionId}/messages/`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch messages: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching messages:', error);
      throw error;
    }
  }

  static async sendMessage(sessionId: string, message: string): Promise<{
    user_message: ChatMessage;
    ai_response: ChatMessage;
  }> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/api/chat/sessions/${sessionId}/send_message/`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ message }),
      });

      if (!response.ok) {
        throw new Error(`Failed to send message: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  }

  static async streamMessage(sessionId: string, message: string): Promise<ReadableStream> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/api/chat/sessions/${sessionId}/stream_message/`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ message }),
      });

      if (!response.ok) {
        throw new Error(`Failed to stream message: ${response.statusText}`);
      }

      if (!response.body) {
        throw new Error('No response body available for streaming');
      }

      return response.body;
    } catch (error) {
      console.error('Error streaming message:', error);
      throw error;
    }
  }

  static async uploadFile(sessionId: string, file: File): Promise<ChatMessage> {
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session?.access_token) {
        throw new Error('No authentication token available');
      }
      
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch(`${API_BASE_URL}/api/chat/sessions/${sessionId}/upload_file/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          // 'Content-Type' is intentionally left out; the browser sets it for multipart/form-data
        },
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Failed to upload file: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error uploading file:', error);
      throw error;
    }
  }

  static async autoTitleSession(sessionId: string): Promise<string> {
    try {
      const headers = await this.getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/api/chat/sessions/${sessionId}/auto_title/`, {
        method: 'POST',
        headers,
      });
      if (!response.ok) {
        throw new Error(`Failed to auto-title session: ${response.statusText}`);
      }
      const data = await response.json();
      if (!data.title) throw new Error('No title returned from auto-title endpoint');
      return data.title;
    } catch (error) {
      console.error('Error auto-titling session:', error);
      throw error;
    }
  }
} 
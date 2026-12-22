'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { ChatSession, ChatMessage, ChatContextType } from '@/types/chat';
import { ChatAPI } from '@/lib/api/chat';
import { createClient } from '@/utils/supabase/client';
import { User } from '@supabase/supabase-js';

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export function ChatProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSession, setCurrentSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const supabase = createClient();

  // Load user and sessions on mount
  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      if (user) {
        loadSessions(true);
      }
    };
    
    getUser();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        loadSessions(true);
      }
    });

    return () => {
      authListener?.subscription.unsubscribe();
    };
  }, []);

  const loadSessions = async (showLoading: boolean = true) => {
    try {
      if (showLoading) setIsLoading(true);
      const sessionsData = await ChatAPI.getSessions();
      setSessions(sessionsData);
      
      // Auto-select the most recent session if none selected
      if (!currentSession && sessionsData.length > 0) {
        await selectSession(sessionsData[0].id);
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
    } finally {
      if (showLoading) setIsLoading(false);
    }
  };

  const createSession = async (): Promise<ChatSession> => {
    try {
      const newSession = await ChatAPI.createSession();
      setSessions(prev => [newSession, ...prev]);
      setCurrentSession(newSession);
      setMessages([]);
      return newSession;
    } catch (error) {
      console.error('Failed to create session:', error);
      throw error;
    }
  };

  const selectSession = async (sessionId: string) => {
    try {
      setIsLoading(true);
      const session = await ChatAPI.getSession(sessionId);
      const sessionMessages = await ChatAPI.getMessages(sessionId);
      
      setCurrentSession(session);
      setMessages(sessionMessages);
    } catch (error) {
      console.error('Failed to select session:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async (message: string) => {
    if (!user) {
      console.error('User not authenticated');
      return;
    }

    let session = currentSession;
    if (!session) {
      // Create a new session if none exists
      session = await createSession();
      setCurrentSession(session);
    }
    const sessionId = session.id;

    try {
      setIsStreaming(true);
      
      // Add user message immediately
      const userMessage: ChatMessage = {
        id: `temp-${Date.now()}`,
        session_id: sessionId,
        user_id: user.id,
        role: 'user',
        content: message,
        created_at: new Date().toISOString(),
      };
      
      setMessages(prev => [...prev, userMessage]);

      // Stream the AI response
      let stream;
      let reader;
      let usedFallback = false;
      try {
        stream = await ChatAPI.streamMessage(sessionId, message);
        reader = stream.getReader();
      } catch (error) {
        console.error('Failed to start streaming:', error);
        // Fallback to non-streaming response
        try {
          const response = await ChatAPI.sendMessage(sessionId, message);
          setMessages(prev => [...prev.slice(0, -1), response.user_message, response.ai_response]);
          await loadSessions(false);
          usedFallback = true;
        } catch (fallbackError) {
          console.error('Fallback also failed:', fallbackError);
          setMessages(prev => [...prev.slice(0, -1), userMessage, {
            id: `error-${Date.now()}`,
            session_id: sessionId,
            user_id: user.id,
            role: 'assistant',
            content: 'I apologize, but I\'m having trouble responding right now. Please try again.',
            created_at: new Date().toISOString(),
          }]);
          return;
        }
      }

      if (!usedFallback) {
        const decoder = new TextDecoder();
        let aiResponse = '';
        const aiMessage: ChatMessage = {
          id: `temp-ai-${Date.now()}`,
          session_id: sessionId,
          user_id: user.id,
          role: 'assistant',
          content: '',
          created_at: new Date().toISOString(),
        };

        setMessages(prev => [...prev.slice(0, -1), userMessage, aiMessage]);

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value);
            const lines = chunk.split('\n');

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                try {
                  const data = JSON.parse(line.slice(6));
                  if (data.chunk) {
                    aiResponse += data.chunk;
                    setMessages(prev => {
                      const newMessages = [...prev];
                      const lastMessage = newMessages[newMessages.length - 1];
                      if (lastMessage.role === 'assistant') {
                        lastMessage.content = aiResponse;
                      }
                      return newMessages;
                    });
                  } else if (data.done) {
                    break;
                  }
                } catch (e) {
                  // Ignore JSON parse errors
                }
              }
            }
          }
        } finally {
          reader.releaseLock();
        }
      }

      // Refresh sessions to update last message info
      await loadSessions(false);

      // Auto-title logic: after at least two messages and if title is 'New Chat'
      const updatedSession = sessions.find(s => s.id === sessionId) || currentSession;
      const sessionMessages = await ChatAPI.getMessages(sessionId);
      if (
        updatedSession &&
        updatedSession.title === 'New Chat' &&
        sessionMessages.length >= 2
      ) {
        await autoTitleSession(sessionId);
      }
    } catch (error) {
      console.error('Failed to send message:', error);
    } finally {
      setIsStreaming(false);
    }
  };

  const regenerateResponse = async () => {
    if (!currentSession || messages.length < 2 || isStreaming) {
      return;
    }

    // Find the last user message
    const lastUserMessage = [...messages].reverse().find(m => m.role === 'user');
    if (!lastUserMessage) {
      return;
    }

    // Remove the last AI response
    const filteredMessages = messages.filter((_, index) => {
      // Remove the last AI message (which should be the last message)
      return index !== messages.length - 1 || messages[messages.length - 1].role !== 'assistant';
    });
    
    setMessages(filteredMessages);

    // Resend the last user message to get a new AI response
    await sendMessage(lastUserMessage.content);
  };

  const deleteSession = async (sessionId: string) => {
    try {
      await ChatAPI.deleteSession(sessionId);
      setSessions(prev => prev.filter(s => s.id !== sessionId));
      
      if (currentSession?.id === sessionId) {
        setCurrentSession(null);
        setMessages([]);
      }
    } catch (error) {
      console.error('Failed to delete session:', error);
    }
  };

  const updateSessionTitle = async (sessionId: string, title: string) => {
    try {
      const updatedSession = await ChatAPI.updateSession(sessionId, title);
      setSessions(prev => prev.map(s => s.id === sessionId ? updatedSession : s));
      
      if (currentSession?.id === sessionId) {
        setCurrentSession(updatedSession);
      }
    } catch (error) {
      console.error('Failed to update session title:', error);
    }
  };

  const uploadFile = async (file: File) => {
    let session = currentSession;
    if (!session) {
      session = await createSession();
    }
    const sessionId = session.id;

    const tempId = `temp-file-${Date.now()}`;
    const fileMessage: ChatMessage = {
      id: tempId,
      session_id: sessionId,
      user_id: user!.id,
      role: 'user',
      content: file.name,
      metadata: { 
        type: 'file_upload',
        fileName: file.name,
        fileSize: file.size,
        isUploading: true
      },
      created_at: new Date().toISOString(),
    };

    setMessages(prev => [...prev, fileMessage]);

    try {
      const response = await ChatAPI.uploadFile(sessionId, file);
      
      // Update the message to show successful upload without text
      setMessages(prev => prev.map(m => 
        m.id === tempId
        ? { 
            ...m, 
            metadata: { 
              ...m.metadata,
              isUploading: false,
              uploadSuccess: true
            }
          }
        : m
      ));

      // Don't add AI response - user should only see the file attachment
    } catch (error) {
      console.error('Failed to upload file:', error);
      setMessages(prev => prev.map(m => 
        m.id === tempId
        ? { 
            ...m, 
            metadata: { 
              ...m.metadata,
              isUploading: false,
              uploadSuccess: false,
              error: 'Upload failed. Please try again.'
            }
          }
        : m
      ));
    }
  };

  const autoTitleSession = async (sessionId: string): Promise<string | null> => {
    try {
      const newTitle = await ChatAPI.autoTitleSession(sessionId);
      await updateSessionTitle(sessionId, newTitle);
      return newTitle;
    } catch (error) {
      console.error('Failed to auto-title session:', error);
      return null;
    }
  };

  const value: ChatContextType = {
    sessions,
    currentSession,
    messages,
    isLoading,
    isStreaming,
    createSession,
    selectSession,
    sendMessage,
    regenerateResponse,
    deleteSession,
    updateSessionTitle,
    uploadFile,
    autoTitleSession,
  };

  return (
    <ChatContext.Provider value={value}>
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const context = useContext(ChatContext);
  if (context === undefined) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
} 
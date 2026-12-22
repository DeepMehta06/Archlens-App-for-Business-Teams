'use client';

import { useChat } from '@/contexts/ChatContext';
import { useEffect, useRef, useCallback } from 'react';
import ChatMessage from './ChatMessage';
import ChatInput from './ChatInput';
import { motion } from 'framer-motion';

import { tw, utils } from '@/config/design-system';

export default function ChatInterface() {
  const { messages, currentSession, sendMessage, regenerateResponse, isStreaming, isLoading, uploadFile } = useChat();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const scrollToBottom = useCallback(() => {
    if (!shouldAutoScrollRef.current) return;
    
    // Cancel any pending scroll
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    
    // Use requestAnimationFrame for smooth performance
    requestAnimationFrame(() => {
      if (messagesContainerRef.current) {
        const container = messagesContainerRef.current;
        const scrollHeight = container.scrollHeight;
        const clientHeight = container.clientHeight;
        const maxScrollTop = scrollHeight - clientHeight;
        
        // Use direct scroll instead of scrollIntoView for better performance
        container.scrollTop = maxScrollTop;
      }
    });
  }, []);

  // Debounced scroll to bottom for streaming messages
  const debouncedScrollToBottom = useCallback(() => {
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    
    scrollTimeoutRef.current = setTimeout(() => {
      scrollToBottom();
    }, 16); // ~60fps
  }, [scrollToBottom]);

  // Check if user has scrolled up manually
  const handleScroll = useCallback(() => {
    if (!messagesContainerRef.current) return;
    
    const container = messagesContainerRef.current;
    const { scrollTop, scrollHeight, clientHeight } = container;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 100;
    
    shouldAutoScrollRef.current = isNearBottom;
  }, []);

  useEffect(() => {
    if (isStreaming) {
      debouncedScrollToBottom();
    } else {
      scrollToBottom();
    }
  }, [messages, isStreaming, debouncedScrollToBottom, scrollToBottom]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  const handleSendMessage = async (message: string) => {
    try {
      await sendMessage(message);
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  };

  const handleFileUpload = async (file: File) => {
    try {
      if (!uploadFile) {
        console.error("uploadFile function is not available on ChatContext");
        return;
      }
      await uploadFile(file);
    } catch (error) {
      console.error('Failed to upload file:', error);
      // Optionally, show an error message to the user
    }
  };

  const handlePresetClick = (preset: string) => {
    if (!isStreaming) {
      handleSendMessage(preset);
    }
  };

  const presetQuestions = [
    "Tell me about my learning profile",
    "What are my major skill gaps?",
    "What is one skill that I am the best at?"
  ];

  if (isLoading) {
    return (
      <div 
        className="flex flex-col h-full min-h-0"
        style={{ 
          fontFamily: 'Segoe UI, Frutiger, Frutiger Linotype, Dejavu Sans, Helvetica Neue, Arial, sans-serif', 
          fontWeight: 400
        }}
      >
        <div className="flex-1 flex items-center justify-center rounded-2xl backdrop-blur-xl min-h-0">
          <div className="text-center">
            <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"></div>
            <p className={utils.cn('text-sm', tw.text.secondary)}>Loading chat...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="flex flex-col h-full min-h-0"
      style={{ 
        fontFamily: 'Segoe UI, Frutiger, Frutiger Linotype, Dejavu Sans, Helvetica Neue, Arial, sans-serif', 
        fontWeight: 400
      }}
    >
      {/* Messages Area - Scrollable within fixed container */}
      <div 
        ref={messagesContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto rounded-2xl backdrop-blur-xl scrollbar-hide min-h-0"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-6 sm:p-8">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="text-center max-w-2xl w-full"
            >
              <h2 className={utils.cn(
                'text-4xl sm:text-5xl font-light tracking-tight mb-8',
                tw.text.primary
              )}>
                What can I help with?
              </h2>
              
              {/* Preset Question Cards */}
              <div className="space-y-3 max-w-md mx-auto">
                {presetQuestions.map((question, index) => (
                  <motion.button
                    key={index}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: index * 0.1 }}
                    onClick={() => handlePresetClick(question)}
                    disabled={isStreaming}
                    className="w-full py-3 px-1 rounded-2xl text-center transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ 
                      backgroundColor: '#151519',
                      fontFamily: 'Segoe UI, Frutiger, Frutiger Linotype, Dejavu Sans, Helvetica Neue, Arial, sans-serif',
                      fontWeight: 400
                    }}
                  >
                    <span className={utils.cn('text-sm', tw.text.primary)}>
                      {question}
                    </span>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          </div>
        ) : (
          <div className="py-4">
            <div className="space-y-1">
              {messages.map((message, index) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  isStreaming={isStreaming && index === messages.length - 1 && message.role === 'assistant'}
                  onRegenerate={message.role === 'assistant' && index === messages.length - 1 ? regenerateResponse : undefined}
                />
              ))}
            </div>
            <div ref={messagesEndRef} className="pb-4" />
          </div>
        )}
      </div>

      {/* Chat Input - Fixed at bottom */}
      <div className="flex-shrink-0 mt-4">
        <ChatInput
          onSendMessage={handleSendMessage}
          onFileUpload={handleFileUpload}
          isStreaming={isStreaming}
          placeholder={
            messages.length === 0 
              ? "Ask me about your learning profile..." 
              : "Continue the conversation..."
          }
        />
      </div>
    </div>
  );
} 
'use client';

import { useState } from 'react';
import ChatInput from '@/components/chat/ChatInput';

export default function TestVoicePage() {
  const [messages, setMessages] = useState<string[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const handleSendMessage = (message: string) => {
    setMessages(prev => [...prev, message]);
    console.log('Message sent:', message);
  };

  const handleFileUpload = (file: File) => {
    console.log('File uploaded:', file.name);
  };

  return (
    <div className="min-h-screen bg-gray-900 p-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-white mb-6">Voice Transcription Test</h1>
        
        <div className="bg-gray-800 rounded-lg p-6 mb-6">
          <h2 className="text-xl font-semibold text-white mb-4">Instructions</h2>
          <ul className="text-gray-300 space-y-2">
            <li>• Click the settings icon to select a microphone</li>
            <li>• Click the microphone icon to start recording</li>
            <li>• Speak clearly into your microphone</li>
            <li>• Click the microphone icon again to stop recording</li>
            <li>• Wait for transcription to complete</li>
            <li>• The transcribed text will appear in the input field</li>
          </ul>
        </div>

        <div className="bg-gray-800 rounded-lg p-6 mb-6">
          <h2 className="text-xl font-semibold text-white mb-4">Test Messages</h2>
          {messages.length === 0 ? (
            <p className="text-gray-400">No messages yet. Try recording something!</p>
          ) : (
            <div className="space-y-2">
              {messages.map((message, index) => (
                <div key={index} className="bg-gray-700 rounded-lg p-3">
                  <p className="text-white">{message}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-gray-800 rounded-lg p-6">
          <h2 className="text-xl font-semibold text-white mb-4">Voice Input Test</h2>
          <ChatInput
            onSendMessage={handleSendMessage}
            onFileUpload={handleFileUpload}
            isStreaming={isStreaming}
            placeholder="Try recording a voice message..."
          />
        </div>

        <div className="mt-6 text-center">
          <button
            onClick={() => setMessages([])}
            className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg transition-colors"
          >
            Clear Messages
          </button>
        </div>
      </div>
    </div>
  );
} 
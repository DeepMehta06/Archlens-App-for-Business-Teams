'use client';

import { useState, KeyboardEvent, useRef, useEffect, useCallback } from 'react';
import { ArrowUp, Loader2, Paperclip, Mic, StopCircle, Settings, ChevronDown, X, File, FileText, Image, Video, Music, Archive, CheckCircle, AlertCircle, Upload } from 'lucide-react';
import { tw, utils } from '@/config/design-system';
import { useAudioDevices } from '@/hooks/useAudioDevices';

interface ChatInputProps {
  onSendMessage: (message: string) => void;
  onFileUpload: (file: File) => void;
  isStreaming: boolean;
  placeholder?: string;
}

interface FileWithProgress {
  file: File;
  id: string;
  progress: number;
  status: 'pending' | 'uploading' | 'completed' | 'error';
  error?: string;
}

// File type configurations
const FILE_TYPES = {
  image: { 
    extensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'], 
    icon: Image, 
    color: 'text-green-400',
    bgColor: 'bg-green-400/10',
    borderColor: 'border-green-400/20'
  },
  video: { 
    extensions: ['.mp4', '.avi', '.mov', '.wmv', '.flv', '.webm'], 
    icon: Video, 
    color: 'text-purple-400',
    bgColor: 'bg-purple-400/10',
    borderColor: 'border-purple-400/20'
  },
  audio: { 
    extensions: ['.mp3', '.wav', '.ogg', '.m4a', '.flac'], 
    icon: Music, 
    color: 'text-blue-400',
    bgColor: 'bg-blue-400/10',
    borderColor: 'border-blue-400/20'
  },
  document: { 
    extensions: ['.pdf', '.doc', '.docx', '.txt', '.rtf'], 
    icon: FileText, 
    color: 'text-orange-400',
    bgColor: 'bg-orange-400/10',
    borderColor: 'border-orange-400/20'
  },
  archive: { 
    extensions: ['.zip', '.rar', '.7z', '.tar', '.gz'], 
    icon: Archive, 
    color: 'text-yellow-400',
    bgColor: 'bg-yellow-400/10',
    borderColor: 'border-yellow-400/20'
  },
  default: { 
    extensions: [], 
    icon: File, 
    color: 'text-gray-400',
    bgColor: 'bg-gray-400/10',
    borderColor: 'border-gray-400/20'
  }
};

// Maximum file size (10MB)
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Audio Visualizer Component
const AudioVisualizer = ({ 
  isRecording, 
  audioStream 
}: { 
  isRecording: boolean;
  audioStream: MediaStream | null;
}) => {
  const [audioData, setAudioData] = useState<number[]>(() => 
    new Array(20).fill(0)
  );
  const animationRef = useRef<number | undefined>(undefined);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (isRecording && audioStream) {
      try {
        // Create audio context and analyser using the existing stream
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        const analyser = audioContext.createAnalyser();
        const source = audioContext.createMediaStreamSource(audioStream);
        
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.85;
        source.connect(analyser);
        
        analyserRef.current = analyser;
        audioContextRef.current = audioContext;
        
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        
        const animate = () => {
          if (analyserRef.current && isRecording) {
            analyserRef.current.getByteFrequencyData(dataArray);
            
            // Convert to normalized values for visualization (take first 20 frequency bins)
            const newAudioData = Array.from(dataArray)
              .slice(0, 20)
              .map(value => Math.min(value / 255, 1));
            
            setAudioData(newAudioData);
            animationRef.current = requestAnimationFrame(animate);
          }
        };
        
        animate();
      } catch (error) {
        console.error('Error setting up audio visualization:', error);
      }
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close();
      }
    };
  }, [isRecording, audioStream]);

  if (!isRecording) return null;

  return (
    <div className="flex items-center gap-1 px-3 py-2">
      <span className="text-sm text-gray-400 mr-3">Recording...</span>
      <div className="flex items-center gap-1">
        {audioData.map((value, index) => (
          <div
            key={index}
            className="bg-red-500 rounded-full transition-all duration-75"
            style={{
              width: '3px',
              height: `${Math.max(6, value * 24 + 4)}px`,
              opacity: 0.7 + (value * 0.3)
            }}
          />
        ))}
      </div>
      <span className="text-xs text-red-400 ml-3 animate-pulse">● REC</span>
    </div>
  );
};

// File preview component
const FilePreview = ({ 
  fileWithProgress, 
  onRemove 
}: { 
  fileWithProgress: FileWithProgress;
  onRemove: (id: string) => void;
}) => {
  const getFileTypeConfig = (fileName: string) => {
    const extension = '.' + fileName.split('.').pop()?.toLowerCase();
    
    for (const [type, config] of Object.entries(FILE_TYPES) as [string, any][]) {
      if (config.extensions.includes(extension)) {
        return config;
      }
    }
    return FILE_TYPES.default;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const config = getFileTypeConfig(fileWithProgress.file.name);
  const IconComponent = config.icon;

  return (
    <div className={`flex items-center gap-3 p-3 rounded-lg border ${config.bgColor} ${config.borderColor} relative`}>
      {/* File Icon */}
      <div className={`flex items-center justify-center w-10 h-10 rounded-lg ${config.bgColor} ${config.borderColor} border`}>
        <IconComponent className={`w-5 h-5 ${config.color}`} />
      </div>

      {/* File Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-white truncate">
            {fileWithProgress.file.name}
          </p>
          <button
            onClick={() => onRemove(fileWithProgress.id)}
            className="flex-shrink-0 w-6 h-6 rounded-full bg-red-500/20 hover:bg-red-500/30 
              flex items-center justify-center transition-colors"
          >
            <X className="w-3 h-3 text-red-400" />
          </button>
        </div>
        
        <div className="flex items-center gap-2 mt-1">
          <p className="text-xs text-gray-400">
            {formatFileSize(fileWithProgress.file.size)}
          </p>
          
          {/* Status indicator */}
          {fileWithProgress.status === 'completed' && (
            <CheckCircle className="w-3 h-3 text-green-400" />
          )}
          {fileWithProgress.status === 'error' && (
            <AlertCircle className="w-3 h-3 text-red-400" />
          )}
          {fileWithProgress.status === 'uploading' && (
            <Loader2 className="w-3 h-3 text-blue-400 animate-spin" />
          )}
        </div>

        {/* Progress bar */}
        {fileWithProgress.status === 'uploading' && (
          <div className="mt-2">
            <div className="w-full bg-gray-700 rounded-full h-1">
              <div 
                className="bg-blue-500 h-1 rounded-full transition-all duration-300"
                style={{ width: `${fileWithProgress.progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Error message */}
        {fileWithProgress.status === 'error' && fileWithProgress.error && (
          <p className="text-xs text-red-400 mt-1">{fileWithProgress.error}</p>
        )}
      </div>
    </div>
  );
};

export default function ChatInput({ 
  onSendMessage,
  onFileUpload,
  isStreaming, 
  placeholder = "Ask Athen anything about your learning profile..." 
}: ChatInputProps) {
  const [message, setMessage] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [transcriptionError, setTranscriptionError] = useState<string>('');
  const [currentAudioStream, setCurrentAudioStream] = useState<MediaStream | null>(null);
  
  // Drag and drop states
  const [isDragOver, setIsDragOver] = useState(false);
  const [filesQueue, setFilesQueue] = useState<FileWithProgress[]>([]);
  const [dragCounter, setDragCounter] = useState(0);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioSettingsRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);

  // Use the audio devices hook
  const { 
    audioDevices, 
    selectedDeviceId, 
    setSelectedDeviceId, 
    refreshDevices, 
    error: audioDeviceError,
    hasPermission 
  } = useAudioDevices();

  // Combine audio device errors with transcription errors
  const displayError = audioDeviceError || transcriptionError;

  // File validation function
  const validateFile = (file: File): string | null => {
    if (file.size > MAX_FILE_SIZE) {
      return `File size exceeds 10MB limit`;
    }
    return null;
  };

  // Generate unique ID for files
  const generateFileId = () => Math.random().toString(36).substr(2, 9);

  // Process files and add to queue
  const processFiles = useCallback((files: File[]) => {
    const validFiles: FileWithProgress[] = [];
    
    files.forEach(file => {
      const error = validateFile(file);
      if (error) {
        // Show error for invalid files
        console.error(`Invalid file ${file.name}: ${error}`);
        return;
      }
      
      validFiles.push({
        file,
        id: generateFileId(),
        progress: 0,
        status: 'pending'
      });
    });

    if (validFiles.length > 0) {
      setFilesQueue(prev => [...prev, ...validFiles]);
    }
  }, []);

  // Drag and drop handlers
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragCounter(prev => prev + 1);
    
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragOver(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragCounter(prev => prev - 1);
    
    if (dragCounter <= 1) {
      setIsDragOver(false);
    }
  }, [dragCounter]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    setIsDragOver(false);
    setDragCounter(0);
    
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      processFiles(files);
    }
  }, [processFiles]);

  // Remove file from queue
  const removeFile = useCallback((fileId: string) => {
    setFilesQueue(prev => prev.filter(f => f.id !== fileId));
  }, []);

  // Upload file with progress simulation
  const uploadFileWithProgress = useCallback(async (fileWithProgress: FileWithProgress) => {
    try {
      // Update status to uploading
      setFilesQueue(prev => 
        prev.map(f => 
          f.id === fileWithProgress.id 
            ? { ...f, status: 'uploading', progress: 0 }
            : f
        )
      );

      // Simulate progress for large files
      const simulateProgress = () => {
        return new Promise<void>((resolve) => {
          let progress = 0;
          const interval = setInterval(() => {
            progress += Math.random() * 30;
            if (progress >= 100) {
              progress = 100;
              clearInterval(interval);
              resolve();
            }
            
            setFilesQueue(prev => 
              prev.map(f => 
                f.id === fileWithProgress.id 
                  ? { ...f, progress: Math.min(progress, 100) }
                  : f
              )
            );
          }, 200);
        });
      };

      // Simulate upload for demo - replace with actual upload logic
      await simulateProgress();
      
      // Call the actual upload function
      await onFileUpload(fileWithProgress.file);
      
      // Mark as completed
      setFilesQueue(prev => 
        prev.map(f => 
          f.id === fileWithProgress.id 
            ? { ...f, status: 'completed', progress: 100 }
            : f
        )
      );

      // Remove completed file after a delay
      setTimeout(() => {
        removeFile(fileWithProgress.id);
      }, 2000);

    } catch (error) {
      // Mark as error
      setFilesQueue(prev => 
        prev.map(f => 
          f.id === fileWithProgress.id 
            ? { 
                ...f, 
                status: 'error', 
                error: error instanceof Error ? error.message : 'Upload failed'
              }
            : f
        )
      );
    }
  }, [onFileUpload, removeFile]);

  // Click outside handler to close audio settings
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (audioSettingsRef.current && !audioSettingsRef.current.contains(event.target as Node)) {
        setShowAudioSettings(false);
      }
    };

    if (showAudioSettings) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showAudioSettings]);

  const getSupportedMimeType = (): string => {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/mpeg',
      'audio/wav'
    ];
    
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    
    return 'audio/webm'; // fallback
  };

  const handleStartRecording = async () => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        setTranscriptionError('');
        
        const constraints = {
          audio: {
            deviceId: selectedDeviceId !== 'default' ? { exact: selectedDeviceId } : undefined,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            sampleRate: 44100
          }
        };
        
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        
        // Use a local variable for chunks to avoid React state race conditions.
        const localAudioChunks: Blob[] = [];
        
        const supportedMimeType = getSupportedMimeType();
        const mediaRecorder = new MediaRecorder(stream, { 
          mimeType: supportedMimeType,
          audioBitsPerSecond: 128000
        });
        mediaRecorderRef.current = mediaRecorder;
        
        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            localAudioChunks.push(event.data);
          }
        };

        mediaRecorder.onstop = async () => {
          // Stop all media tracks before creating the blob
          stream.getTracks().forEach(track => track.stop());
          setCurrentAudioStream(null);
          
          if (localAudioChunks.length > 0) {
            const audioBlob = new Blob(localAudioChunks, { type: supportedMimeType });
            await handleTranscription(audioBlob);
          }
        };

        mediaRecorder.start();
        setIsRecording(true);
        setCurrentAudioStream(stream);
      } catch (error) {
        console.error('Error accessing microphone:', error);
        setTranscriptionError('Failed to access microphone. Please check permissions.');
      }
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result.split(',')[1]); // Remove data:audio/...;base64, prefix
        } else {
          reject(new Error('Failed to convert blob to base64'));
        }
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const handleTranscription = async (audioBlob: Blob) => {
    try {
      setIsTranscribing(true);
      setTranscriptionError('');
      
      const base64Audio = await blobToBase64(audioBlob);
      
      const response = await fetch('/api/transcribe/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          audio: base64Audio,
          mimeType: audioBlob.type
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Network error' }));
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      if (data.transcription) {
        // Append transcription to existing message
        const newMessage = message ? `${message} ${data.transcription}` : data.transcription;
        setMessage(newMessage);
        setTimeout(adjustTextareaHeight, 0);
      } else {
        throw new Error('No transcription received');
      }
    } catch (error) {
      console.error('Transcription error:', error);
      setTranscriptionError(
        error instanceof Error 
          ? error.message 
          : 'Failed to transcribe audio. Please try again.'
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleMicClick = () => {
    if (isRecording) {
      handleStopRecording();
    } else {
      handleStartRecording();
    }
  };

  const handleSubmit = () => {
    if (message.trim() && !isStreaming && !isRecording && !isTranscribing) {
      onSendMessage(message.trim());
      setMessage('');
    }
  };

  const handleKeyPress = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      processFiles(files);
    }
    // Reset input value to allow same file selection
    e.target.value = '';
  };

  const handleAttachClick = () => {
    fileInputRef.current?.click();
  };

  const toggleAudioSettings = () => {
    setShowAudioSettings(!showAudioSettings);
  };

  const handleDeviceChange = (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    setShowAudioSettings(false);
  };

  const getMicButtonText = () => {
    if (isTranscribing) return "Processing...";
    if (isRecording) return "Stop recording";
    return "Start voice recording";
  };

  const adjustTextareaHeight = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const scrollHeight = textareaRef.current.scrollHeight;
      const minHeight = 80;
      const maxHeight = 200;
      const newHeight = Math.max(minHeight, Math.min(maxHeight, scrollHeight));
      textareaRef.current.style.height = `${newHeight}px`;
    }
  };

  // Handle message change with auto-resize
  const handleMessageChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessage(e.target.value);
    // Use setTimeout to ensure the value is updated before adjusting height
    setTimeout(adjustTextareaHeight, 0);
  };

  // Adjust height when component mounts or message changes
  useEffect(() => {
    adjustTextareaHeight();
  }, [message]);

  // Auto-upload pending files
  useEffect(() => {
    const pendingFiles = filesQueue.filter(f => f.status === 'pending');
    pendingFiles.forEach(file => {
      uploadFileWithProgress(file);
    });
  }, [filesQueue, uploadFileWithProgress]);

  return (
    <div className="relative">
      {/* Audio Settings Dropdown */}
      {showAudioSettings && (
        <div className="absolute bottom-full right-0 mb-2 z-50">
          <div 
            ref={audioSettingsRef}
            className="w-80 p-3 rounded-xl shadow-xl border border-gray-600/30" 
            style={{ backgroundColor: '#151519' }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-300">Select Microphone</span>
              <button
                onClick={() => refreshDevices()}
                className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
              >
                Refresh
              </button>
            </div>
            <div className="space-y-2">
              {audioDevices.map((device) => (
                <button
                  key={device.deviceId}
                  onClick={() => handleDeviceChange(device.deviceId)}
                  className={`w-full text-left p-2 rounded-lg text-sm transition-all duration-200 ${
                    selectedDeviceId === device.deviceId
                      ? 'bg-red-600/20 border border-red-500/50 text-red-400 shadow-md'
                      : 'bg-gray-700/80 text-gray-300 hover:bg-gray-600/80 border border-transparent'
                  }`}
                >
                  <span className="block truncate">{device.label}</span>
                  {selectedDeviceId === device.deviceId && (
                    <span className="text-xs text-red-400/80 mt-1 block">Currently selected</span>
                  )}
                </button>
              ))}
              {audioDevices.length === 0 && (
                <div className="text-center py-4">
                  <p className="text-sm text-gray-400">No microphones found</p>
                  <button
                    onClick={() => refreshDevices()}
                    className="text-xs text-blue-400 hover:text-blue-300 mt-2"
                  >
                    Try refreshing
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Error Display */}
      {displayError && (
        <div className="mb-2 p-3 rounded-xl bg-red-900/20 border border-red-500/30 relative z-10">
          <p className="text-sm text-red-400">{displayError}</p>
        </div>
      )}

      {/* Files Queue Display */}
      {filesQueue.length > 0 && (
        <div className="mb-4 space-y-2">
          {filesQueue.map((fileWithProgress) => (
            <FilePreview
              key={fileWithProgress.id}
              fileWithProgress={fileWithProgress}
              onRemove={removeFile}
            />
          ))}
        </div>
      )}

      {/* Main Container */}
      <div className="relative rounded-2xl p-4 mb-4" style={{ backgroundColor: '#0F0F0F' }}>
        {/* Chat Input Area with Drag and Drop */}
        <div 
          ref={dropZoneRef}
          className={`relative rounded-xl p-4 min-h-[120px] transition-all duration-200 ${
            isDragOver 
              ? 'border-2 border-blue-500 border-dashed bg-blue-500/5' 
              : 'border border-transparent'
          }`}
          style={{ backgroundColor: isDragOver ? 'rgba(59, 130, 246, 0.05)' : '#1A1A1E' }}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          {/* Drag and Drop Overlay */}
          {isDragOver && (
            <div className="absolute inset-0 flex items-center justify-center bg-blue-500/10 rounded-xl z-10">
              <div className="text-center">
                <Upload className="w-8 h-8 text-blue-400 mx-auto mb-2" />
                <p className="text-blue-400 font-medium">Drop files here to upload</p>
                <p className="text-blue-400/70 text-sm">Multiple files supported (max 10MB each)</p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <textarea
              value={message}
              onChange={handleMessageChange}
              onKeyPress={handleKeyPress}
              placeholder={
                isTranscribing 
                  ? "Processing audio..." 
                  : isRecording 
                    ? "" // Empty placeholder when recording - visualizer will show instead
                    : placeholder
              }
              disabled={isStreaming || isRecording || isTranscribing}
              className="flex-1 bg-transparent text-white placeholder-gray-400 resize-none 
                focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed
                overflow-hidden border-0 min-h-[80px]"
              style={{
                fontFamily: 'Geist, system-ui, sans-serif',
                fontSize: '16px',
                lineHeight: '24px',
                height: '80px' // Will be overridden by auto-resize function
              }}
              rows={3}
              ref={textareaRef}
            />
            
            {/* Audio Visualizer - shows when recording */}
            {isRecording && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <AudioVisualizer isRecording={isRecording} audioStream={currentAudioStream} />
              </div>
            )}

            {/* File Upload Button */}
            <button
              onClick={handleAttachClick}
              disabled={isStreaming || isRecording}
              className="w-10 h-10 rounded-full
                disabled:opacity-50 disabled:cursor-not-allowed
                flex items-center justify-center transition-all duration-200
                flex-shrink-0"
              style={{
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                border: 'none'
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(59, 130, 246, 0.3)'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(59, 130, 246, 0.2)'}
            >
              <Paperclip className="w-5 h-5 text-blue-400" />
            </button>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileChange}
              className="hidden"
              multiple
              accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.rtf,.zip,.rar,.7z,.tar,.gz"
            />

            {/* Microphone Settings Button */}
            <button
              onClick={toggleAudioSettings}
              disabled={isStreaming || isRecording || isTranscribing}
              className="w-10 h-10 rounded-full
                disabled:opacity-50 disabled:cursor-not-allowed
                flex items-center justify-center transition-all duration-200
                flex-shrink-0"
              style={{
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                border: 'none'
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(59, 130, 246, 0.3)'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(59, 130, 246, 0.2)'}
              title="Microphone settings"
            >
              <Settings className="w-4 h-4 text-blue-400" />
            </button>

            {/* Microphone Button */}
            <button
              onClick={handleMicClick}
              disabled={isStreaming || isTranscribing}
              className="w-10 h-10 rounded-full
                disabled:opacity-50 disabled:cursor-not-allowed
                flex items-center justify-center transition-all duration-200
                flex-shrink-0"
              style={{
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                border: 'none'
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(59, 130, 246, 0.3)'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(59, 130, 246, 0.2)'}
              title={getMicButtonText()}
            >
              {isTranscribing ? (
                <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
              ) : isRecording ? (
                <StopCircle className="w-5 h-5 text-red-500 animate-pulse" />
              ) : (
                <Mic className="w-5 h-5 text-blue-400" />
              )}
            </button>

            <button
              onClick={handleSubmit}
              disabled={!message.trim() || isStreaming || isRecording || isTranscribing}
              className="w-10 h-10 rounded-full bg-blue-500 hover:bg-blue-600 
                disabled:opacity-50 disabled:cursor-not-allowed
                flex items-center justify-center transition-all duration-200
                hover:scale-105 active:scale-95 flex-shrink-0"
            >
              {isStreaming ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <ArrowUp className="w-4 h-4 text-white" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
import { useState, useEffect, useCallback } from 'react';

export interface AudioDevice {
  deviceId: string;
  label: string;
  groupId: string;
}

export interface UseAudioDevicesReturn {
  audioDevices: AudioDevice[];
  selectedDeviceId: string;
  isLoading: boolean;
  error: string | null;
  setSelectedDeviceId: (deviceId: string) => void;
  refreshDevices: () => Promise<void>;
  hasPermission: boolean;
  requestPermission: () => Promise<boolean>;
}

export function useAudioDevices(): UseAudioDevicesReturn {
  const [audioDevices, setAudioDevices] = useState<AudioDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('default');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState(false);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    try {
      setError(null);
      // Request microphone permission
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Stop the stream immediately - we just needed permission
      stream.getTracks().forEach(track => track.stop());
      setHasPermission(true);
      return true;
    } catch (error: any) {
      console.error('Error requesting microphone permission:', error);
      
      let errorMessage = 'Could not access microphone. ';
      if (error.name === 'NotFoundError') {
        errorMessage += 'No microphone found.';
      } else if (error.name === 'NotAllowedError') {
        errorMessage += 'Please allow microphone access.';
      } else if (error.name === 'NotReadableError') {
        errorMessage += 'Microphone is being used by another application.';
      } else {
        errorMessage += 'Please check permissions.';
      }
      
      setError(errorMessage);
      setHasPermission(false);
      return false;
    }
  }, []);

  const loadAudioDevices = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Check if MediaDevices API is supported
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        throw new Error('Your browser does not support audio device enumeration.');
      }

      // Get permission first if we don't have it
      if (!hasPermission) {
        const permissionGranted = await requestPermission();
        if (!permissionGranted) {
          return;
        }
      }

      // Enumerate devices
      const devices = await navigator.mediaDevices.enumerateDevices();
      
      const audioInputs = devices
        .filter(device => device.kind === 'audioinput')
        .map(device => ({
          deviceId: device.deviceId,
          label: device.label || `Microphone ${device.deviceId.slice(0, 8)}`,
          groupId: device.groupId
        }));

      setAudioDevices(audioInputs);

      // Set default device if none selected and devices are available
      if (selectedDeviceId === 'default' && audioInputs.length > 0) {
        // Try to find the default device first
        const defaultDevice = audioInputs.find(device => 
          device.label.toLowerCase().includes('default') ||
          device.deviceId === 'default'
        );
        
        setSelectedDeviceId(defaultDevice?.deviceId || audioInputs[0].deviceId);
      }

      // Store selected device in localStorage for persistence
      if (selectedDeviceId !== 'default') {
        localStorage.setItem('preferred-audio-device', selectedDeviceId);
      }

    } catch (error: any) {
      console.error('Error loading audio devices:', error);
      setError(error.message || 'Failed to load audio devices.');
    } finally {
      setIsLoading(false);
    }
  }, [hasPermission, requestPermission, selectedDeviceId]);

  const refreshDevices = useCallback(async () => {
    await loadAudioDevices();
  }, [loadAudioDevices]);

  // Load devices on mount
  useEffect(() => {
    // Try to restore previously selected device
    const savedDeviceId = localStorage.getItem('preferred-audio-device');
    if (savedDeviceId) {
      setSelectedDeviceId(savedDeviceId);
    }

    loadAudioDevices();
  }, [loadAudioDevices]);

  // Listen for device changes
  useEffect(() => {
    const handleDeviceChange = () => {
      console.log('Audio devices changed, refreshing...');
      loadAudioDevices();
    };

    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
      
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
      };
    }
  }, [loadAudioDevices]);

  // Update localStorage when selected device changes
  const updateSelectedDeviceId = useCallback((deviceId: string) => {
    setSelectedDeviceId(deviceId);
    if (deviceId !== 'default') {
      localStorage.setItem('preferred-audio-device', deviceId);
    } else {
      localStorage.removeItem('preferred-audio-device');
    }
  }, []);

  return {
    audioDevices,
    selectedDeviceId,
    isLoading,
    error,
    setSelectedDeviceId: updateSelectedDeviceId,
    refreshDevices,
    hasPermission,
    requestPermission
  };
} 
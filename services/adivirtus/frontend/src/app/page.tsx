'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { LogOut, User, ChevronDown, Settings, Menu } from 'lucide-react'

import ChatInterface from '@/components/chat/ChatInterface'
import Sidebar from '@/components/Sidebar'
import { colors, fonts, tw, components, animations, utils } from '@/config/design-system'

// Dark-themed notification component
function Notification({ message, type, onDismiss }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -50, x: "-50%" }}
      animate={{ opacity: 1, y: 0, x: "-50%" }}
      exit={{ opacity: 0, y: -50, x: "-50%" }}
      className={utils.cn(
        "fixed top-4 left-1/2 transform -translate-x-1/2 px-6 py-4 rounded-2xl shadow-2xl z-50 backdrop-blur-xl font-medium bg-zinc-900/90 border",
        type === 'success' 
          ? "border-emerald-500/30 text-emerald-400" 
          : "border-rose-500/30 text-rose-400"
      )}
      style={{ fontFamily: fonts.primary }}
    >
      <div className="flex items-center">
        <span className="text-white">{message}</span>
        <button 
          onClick={onDismiss} 
          className="ml-4 text-gray-400 hover:text-white transition-colors"
        >
          ×
        </button>
      </div>
    </motion.div>
  )
}

// Dark-themed circular progress component
function CircularProgress({ percentage, size = 80, strokeWidth = 8, color = '#3B82F6', label = "" }: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const strokeDasharray = `${circumference} ${circumference}`;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#374151"
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="transparent"
          strokeDasharray={strokeDasharray}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset }}
          transition={{ duration: 1.5, ease: "easeInOut" }}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono font-bold text-white text-sm">
          {percentage}%
        </span>
        {label && (
          <span className="text-gray-500 text-xs mt-1">{label}</span>
        )}
      </div>
    </div>
  );
}

interface User {
  id: string;
  email?: string;
  user_metadata?: {
    name?: string;
    avatar_url?: string;
  };
}

interface UserData {
  job_title?: string | null;
}

export default function Dashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);

  // Click outside handler for dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    }
    
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [menuRef]);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const supabase = createClient();
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error('Session error:', error);
          router.push('/auth/signin');
          return;
        }

        if (!session) {
          router.push('/auth/signin');
          return;
        }

        setUser(session.user);

        // Fetch user profile data
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('job_title')
          .eq('id', session.user.id)
          .single();

        if (profile) {
          setUserData(profile);
        }

      } catch (error) {
        console.error('Error fetching user:', error);
        router.push('/auth/signin');
      } finally {
        setLoading(false);
      }
    };

    fetchUser();
  }, [router]);

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('Logout error:', error);
      }
      router.push('/auth/signin');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  // Dark-themed loading screen
  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center" style={{ fontFamily: fonts.primary }}>
        <div className="text-center">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center shadow-2xl shadow-blue-500/20 mb-6 mx-auto animate-pulse">
            <span className="text-2xl font-bold text-white" style={{ fontFamily: fonts.primary }}>A</span>
          </div>
          <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-gray-400 font-medium">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  // Dark-themed welcome screen for non-authenticated users
  if (!user) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center p-6 relative overflow-hidden" style={{ fontFamily: fonts.primary }}>
        {/* Dark background glow */}
        <div className="absolute top-1/4 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-blue-600/5 rounded-full blur-3xl" />
        
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="relative z-10 text-center"
        >
          <div className="w-20 h-20 bg-blue-600 rounded-2xl flex items-center justify-center shadow-2xl shadow-blue-500/20 mb-8 mx-auto">
            <span className="text-4xl font-bold text-white" style={{ fontFamily: fonts.primary }}>A</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Welcome to Adivirtus AI
          </h1>
          <p className="text-gray-400 font-medium mb-12 text-center max-w-md leading-relaxed">
            Discover your potential with personalized AI-powered learning experiences tailored just for you.
          </p>
          <Link 
            href="/auth/signin" 
            className="inline-flex items-center px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium shadow-xl shadow-blue-500/20 hover:shadow-2xl hover:shadow-blue-500/30 active:scale-95"
          >
            Get Started
          </Link>
        </motion.div>
      </div>
    );
  }

  const name = user.user_metadata?.name || 'User';
  const jobTitle = userData?.job_title || 'Developer';
  const avatarUrl = user.user_metadata?.avatar_url;
  const email = user.email;
  const firstName = name.split(' ')[0];

  // Dark-themed authenticated dashboard
  return (
    <div className="h-screen flex flex-col overflow-hidden bg-black">
      {/* Main Sidebar */}
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      {/* User Menu - Top Right Corner - Dark themed */}
      <div className="fixed top-4 right-4 z-50" ref={menuRef}>
        <button 
          onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
          className="flex items-center gap-3 p-2 rounded-xl backdrop-blur-sm transition-all duration-200 bg-zinc-900/70 border border-zinc-800/50 hover:bg-zinc-900/90"
        >
          <div className="w-8 h-8 rounded-full overflow-hidden bg-blue-600 flex items-center justify-center">
            {avatarUrl ? (
              <img src={avatarUrl} alt={name} className="w-full h-full object-cover" />
            ) : (
              <span className="text-white text-sm font-semibold">{name[0]}</span>
            )}
          </div>
          <span className="hidden sm:block text-sm font-medium text-white">
            {firstName}
          </span>
          <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`} />
        </button>
        
        <AnimatePresence>
          {isUserMenuOpen && (
            <motion.div 
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="absolute right-0 mt-2 w-64 bg-zinc-900/95 backdrop-blur-xl rounded-2xl shadow-lg overflow-hidden z-50 border border-zinc-800/50"
            >
              <div className="p-4 border-b border-zinc-800/50">
                <p className="font-semibold text-white">{name}</p>
                <p className="text-sm truncate text-gray-400">{email}</p>
                {jobTitle && (
                  <div className="mt-2">
                    <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-medium bg-blue-500/20 text-blue-400 border border-blue-500/30">
                      {jobTitle}
                    </span>
                  </div>
                )}
              </div>
              <div className="py-2">
                <Link 
                  href="/profile" 
                  className="flex items-center px-4 py-2 text-sm text-gray-300 hover:bg-zinc-800/50 hover:text-white transition-colors"
                  onClick={() => setIsUserMenuOpen(false)}
                >
                  <User className="w-4 h-4 mr-3" />
                  Profile Settings
                </Link>
                <Link 
                  href="/settings" 
                  className="flex items-center px-4 py-2 text-sm text-gray-300 hover:bg-zinc-800/50 hover:text-white transition-colors"
                  onClick={() => setIsUserMenuOpen(false)}
                >
                  <Settings className="w-4 h-4 mr-3" />
                  Preferences
                </Link>
                <button 
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    handleLogout();
                  }}
                  className="flex items-center w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
                >
                  <LogOut className="w-4 h-4 mr-3" />
                  Sign Out
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Main Content Area - Dark themed */}
      <div className="flex-1 flex flex-col max-w-7xl mx-auto w-full px-2 sm:px-3 lg:px-4 py-4 sm:py-6 lg:py-8 min-h-0">
        {/* Mobile Menu Button - Dark themed */}
        <div className="lg:hidden mb-4 flex-shrink-0">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 rounded-xl backdrop-blur-sm transition-all duration-200 bg-zinc-900/70 border border-zinc-800/50 hover:bg-zinc-900/90"
          >
            <Menu className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        {/* Chat Interface Container - Dark themed */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="flex-1 flex flex-col min-h-0"
        >
          <div className="flex-1 flex flex-col p-2 sm:p-4 lg:p-6 rounded-2xl backdrop-blur-xl min-h-0 bg-black">
            <div className="flex-1 flex flex-col max-w-5xl mx-auto w-full min-h-0">
              <ChatInterface />
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

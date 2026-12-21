'use client'

import { motion, AnimatePresence } from 'framer-motion'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { useChat } from '@/contexts/ChatContext'
import { ChatContextType } from '@/types/chat'
import { MessageSquare, Plus, Trash2, Edit2, Sparkles } from 'lucide-react'

interface SidebarProps {
  isOpen: boolean
  onClose: () => void
}

interface User {
  email?: string | undefined
  user_metadata?: {
    name?: string
    avatar_url?: string
  }
  id?: string
}

interface NavItem {
  name: string
  path: string
  icon: string
  badge?: string
  isDropdown?: boolean
  dropdownItems?: NavItem[]
  dynamicPath?: boolean
}

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  const pathname = usePathname()
  const [user, setUser] = useState<User | null>(null)
  const [openDropdown, setOpenDropdown] = useState<string | null>(null)
  const [gapAnalysisId, setGapAnalysisId] = useState<string | null>(null)
  const [loadingGapAnalysis, setLoadingGapAnalysis] = useState(false)
  const [editingSession, setEditingSession] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [autoTitlingSession, setAutoTitlingSession] = useState<string | null>(null)
  const router = useRouter()
  
  // Chat functionality - make it optional to avoid context errors
  let chatContext: ChatContextType | null = null
  let hasChatContext = false
  try {
    chatContext = useChat()
    hasChatContext = true
  } catch (error) {
    // Chat context not available, chat features will be disabled
    console.log('Chat context not available in Sidebar')
    hasChatContext = false
  }

  const supabase = createClient()

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      
      if (user?.id) {
        fetchGapAnalysisId(user.id)
      }
    }
    
    getUser()

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)
      
      if (session?.user?.id) {
        fetchGapAnalysisId(session.user.id)
      }
    })

    return () => {
      authListener?.subscription.unsubscribe()
    }
  }, [])
  
  const fetchGapAnalysisId = async (userId: string): Promise<string | null> => {
    try {
      setLoadingGapAnalysis(true)
      
      // Use the API endpoint instead of direct Supabase query
      const response = await fetch(`/api/gap-analysis/check-baseline`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          userId: userId 
        })
      })
      
      if (!response.ok) {
        throw new Error('Failed to fetch gap analysis')
      }
      
      const data = await response.json()
      
      if (data.exists && data.baselineId) {
        console.log('Gap Analysis ID found:', data.baselineId)
        setGapAnalysisId(data.baselineId)
        return data.baselineId
      } else {
        console.log('No gap analysis found for user')
        setGapAnalysisId(null)
        return null
      }
    } catch (error) {
      console.error('Error fetching gap analysis ID:', error)
      setGapAnalysisId(null)
      return null
    } finally {
      setLoadingGapAnalysis(false)
    }
  }

  const handleSignOut = async () => {
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      router.push('/auth/signin')
      toast.success('Signed out successfully')
    } catch (error) {
      console.error('Error signing out:', error)
      toast.error('Failed to sign out')
    }
  }

  // Handle click for Gap Analysis if the ID isn't loaded yet
  const handleGapAnalysisClick = async (e: React.MouseEvent) => {
    e.preventDefault() // Always prevent default navigation
    router.push('/technical-assessment')
  }

  // Chat handler functions - only available when context exists
  const handleCreateSession = async () => {
    if (!hasChatContext || !chatContext) return
    try {
      await chatContext.createSession()
    } catch (error) {
      console.error('Failed to create session:', error)
    }
  }

  const handleSelectSession = async (sessionId: string) => {
    if (!hasChatContext || !chatContext) return
    try {
      await chatContext.selectSession(sessionId)
    } catch (error) {
      console.error('Failed to select session:', error)
    }
  }

  const handleDeleteSession = async (sessionId: string, e: React.MouseEvent) => {
    if (!hasChatContext || !chatContext) return
    e.stopPropagation()
    if (confirm('Are you sure you want to delete this chat?')) {
      try {
        await chatContext.deleteSession(sessionId)
      } catch (error) {
        console.error('Failed to delete session:', error)
      }
    }
  }

  const handleEditSession = (sessionId: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setEditingSession(sessionId)
    setEditTitle(title)
  }

  const handleSaveEdit = async (sessionId: string) => {
    if (!hasChatContext || !chatContext) return
    if (editTitle.trim()) {
      try {
        await chatContext.updateSessionTitle(sessionId, editTitle.trim())
        setEditingSession(null)
        setEditTitle('')
      } catch (error) {
        console.error('Failed to update session title:', error)
      }
    }
  }

  const handleCancelEdit = () => {
    setEditingSession(null)
    setEditTitle('')
  }

  const handleAutoTitle = async (sessionId: string, e: React.MouseEvent) => {
    if (!hasChatContext || !chatContext) return
    e.stopPropagation()
          setAutoTitlingSession(sessionId)
      try {
        await chatContext.autoTitleSession(sessionId)
      } catch (error) {
        console.error('Failed to auto-generate title:', error)
      } finally {
        setAutoTitlingSession(null)
      }
  }

  // Navigation items - Dark mode themed
  const navItems: NavItem[] = [
    {
      name: 'Chatbot',
      path: '/',
      icon: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2H5a2 2 0 00-2-2z'
    },
    {
      name: 'Skills & Assessments',
      path: '/assessments',
      icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
      isDropdown: true,
      dropdownItems: [
        { 
          name: 'Onboarding Assessment', 
          path: '/assessments', 
          icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z' 
        },
        { 
          name: 'Technical Assessment', 
          path: '/technical-assessment', 
          icon: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
          badge: 'Core'
        }
      ]
    },
    {
      name: 'Gap Analysis',
      path: gapAnalysisId ? `/skill-gap-analysis/${gapAnalysisId}` : '/technical-assessment',
      dynamicPath: true,
      icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
      badge: loadingGapAnalysis ? 'Loading...' : (gapAnalysisId ? 'Ready' : 'Start')
    },
    {
      name: 'Profile & Settings',
      path: '/profile',
      icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z'
    },
    {
      name: 'HR Dashboard',
      path: '/hrdashboard',
      icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
      badge: 'Beta'
    }
  ]

  const toggleDropdown = (name: string) => {
    setOpenDropdown(openDropdown === name ? null : name)
  }

  // Dark mode nav item styling
  const getNavItemClasses = (isActive: boolean) => {
    return `flex items-center px-3 py-2.5 rounded-xl transition-all duration-200 ${
      isActive 
        ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' 
        : 'text-gray-400 hover:bg-zinc-800/50 hover:text-white'
    }`
  }

  // Dark mode dropdown button styling
  const getDropdownButtonClasses = (isOpen: boolean) => {
    return `w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-all duration-200 ${
      isOpen 
        ? 'bg-blue-500/20 text-blue-400' 
        : 'text-gray-400 hover:bg-zinc-800/50 hover:text-white'
    }`
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Dark backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-md z-[60]"
          />

          {/* Dark Sidebar */}
          <motion.div
            initial={{ x: '-100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-100%', opacity: 0 }}
            transition={{ 
              type: "spring",
              stiffness: 400,
              damping: 40,
              mass: 1
            }}
            className="fixed left-0 top-0 bottom-0 w-72 bg-zinc-900/95 backdrop-blur-xl z-[70] shadow-2xl border-r border-zinc-800/50"
          >
            <div className="h-full flex flex-col">
              {/* App Logo - Dark themed */}
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="p-6 flex items-center"
              >
                <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg">
                  <span className="text-lg font-semibold text-white">A</span>
                </div>
                <span className="ml-3 text-base font-medium text-white">
                  Adivirtus
                </span>
              </motion.div>
              
              {/* Navigation Section - Dark themed */}
              <div className="flex-1 overflow-y-auto py-4 px-4">
                <nav className="space-y-1">
                  {navItems.map((item, index) => (
                    <motion.div 
                      key={item.name}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.05 * (index + 1) }}
                    >
                      {item.isDropdown ? (
                        <div className="mb-1">
                          <button
                            onClick={() => toggleDropdown(item.name)}
                            className={getDropdownButtonClasses(openDropdown === item.name)}
                          >
                            <div className="flex items-center">
                              <div className="w-7 h-7 bg-zinc-800 rounded-full flex items-center justify-center">
                                <svg
                                  className="w-4 h-4"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.5}
                                    d={item.icon}
                                  />
                                </svg>
                              </div>
                              <span className="ml-2.5 font-medium text-sm">
                                {item.name}
                              </span>
                            </div>
                            
                            <motion.svg
                              animate={{ rotate: openDropdown === item.name ? 180 : 0 }}
                              className="w-4 h-4 text-gray-500"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={1.5}
                                d="M19 9l-7 7-7-7"
                              />
                            </motion.svg>
                          </button>
                          
                          <AnimatePresence>
                            {openDropdown === item.name && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden mt-1 ml-2"
                              >
                                <div className="pl-5 space-y-1 border-l border-zinc-700 ml-3.5">
                                  {item.dropdownItems?.map((subItem) => (
                                    <Link
                                      key={subItem.name}
                                      href={subItem.path}
                                      className={`flex items-center py-2 px-3 rounded-lg transition-all duration-200 ${
                                        pathname === subItem.path 
                                          ? 'bg-blue-500/20 text-blue-400'
                                          : 'text-gray-500 hover:bg-zinc-800/50 hover:text-white'
                                      }`}
                                    >
                                      <svg
                                        className="w-4 h-4 text-gray-500"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                      >
                                        <path
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                          strokeWidth={1.5}
                                          d={subItem.icon}
                                        />
                                      </svg>
                                      <span className="ml-2 font-medium text-sm">
                                        {subItem.name}
                                      </span>
                                      {subItem.badge && (
                                        <span className={`ml-auto px-1.5 py-0.5 text-[10px] font-medium rounded-md ${
                                          subItem.badge === 'New' 
                                            ? 'bg-emerald-500/20 text-emerald-400'
                                            : subItem.badge === 'Core'
                                            ? 'bg-orange-500/20 text-orange-400'
                                            : 'bg-blue-500/20 text-blue-400'
                                        }`}>
                                          {subItem.badge}
                                        </span>
                                      )}
                                    </Link>
                                  ))}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      ) : (
                        item.dynamicPath ? (
                          <button
                            onClick={handleGapAnalysisClick}
                            disabled={loadingGapAnalysis}
                            className={getNavItemClasses(pathname.startsWith('/skill-gap-analysis'))}
                          >
                            <div className="w-7 h-7 bg-zinc-800 rounded-full flex items-center justify-center">
                              {loadingGapAnalysis ? (
                                <div className="w-3 h-3 border border-gray-400 border-t-transparent rounded-full animate-spin" />
                              ) : (
                                <svg
                                  className="w-4 h-4"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.5}
                                    d={item.icon}
                                  />
                                </svg>
                              )}
                            </div>
                            <span className="ml-2.5 font-medium text-sm">
                              {item.name}
                            </span>
                            {item.badge && (
                              <span className={`ml-auto px-1.5 py-0.5 text-[10px] font-medium rounded-md ${
                                item.badge === 'Ready' 
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : item.badge === 'Loading...'
                                  ? 'bg-yellow-500/20 text-yellow-400'
                                  : 'bg-blue-500/20 text-blue-400'
                              }`}>
                                {item.badge}
                              </span>
                            )}
                          </button>
                        ) : (
                          <Link
                            href={item.path}
                            className={getNavItemClasses(pathname === item.path)}
                          >
                            <div className="w-7 h-7 bg-zinc-800 rounded-full flex items-center justify-center">
                              <svg
                                className="w-4 h-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={1.5}
                                  d={item.icon}
                                />
                              </svg>
                            </div>
                            <span className="ml-2.5 font-medium text-sm">
                              {item.name}
                            </span>
                            {item.badge && (
                              <span className={`ml-auto px-1.5 py-0.5 text-[10px] font-medium rounded-md ${
                                item.badge === 'AI' 
                                  ? 'bg-purple-500/20 text-purple-400'
                                  : item.badge === 'Beta'
                                  ? 'bg-orange-500/20 text-orange-400'
                                  : 'bg-blue-500/20 text-blue-400'
                              }`}>
                                {item.badge}
                              </span>
                            )}
                          </Link>
                        )
                      )}
                    </motion.div>
                  ))}
                </nav>
              </div>
              
              {/* Chat Sessions Section - Dark themed */}
              {hasChatContext && chatContext && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="px-4 pb-4 border-t border-zinc-800/50"
                >
                  <div className="pt-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
                        Chat Sessions
                      </h3>
                      <button
                        onClick={handleCreateSession}
                        className="p-1.5 text-gray-400 hover:text-white hover:bg-zinc-800/50 rounded-lg transition-colors"
                        title="New Chat"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {chatContext.sessions.map((session) => (
                        <div key={session.id} className="group relative">
                          {editingSession === session.id ? (
                            <div className="flex items-center space-x-2 p-2 bg-zinc-800/50 rounded-lg">
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveEdit(session.id)
                                  if (e.key === 'Escape') handleCancelEdit()
                                }}
                                className="flex-1 bg-transparent text-white text-xs border-none outline-none"
                                autoFocus
                              />
                              <button
                                onClick={() => handleSaveEdit(session.id)}
                                className="text-emerald-400 hover:text-emerald-300 p-1"
                              >
                                ✓
                              </button>
                              <button
                                onClick={handleCancelEdit}
                                className="text-red-400 hover:text-red-300 p-1"
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <div className="group relative">
                              <div
                                onClick={() => handleSelectSession(session.id)}
                                className={`w-full text-left p-2 rounded-lg transition-colors group-hover:bg-zinc-800/50 cursor-pointer ${
                                  chatContext.currentSession?.id === session.id
                                    ? 'bg-blue-500/20 text-blue-400'
                                    : 'text-gray-400 hover:text-white'
                                }`}
                              >
                                <div className="flex items-center">
                                  <MessageSquare className="w-3 h-3 flex-shrink-0 mr-2" />
                                  <span className="text-xs font-medium truncate flex-1">
                                    {session.title || 'New Chat'}
                                  </span>
                                </div>
                              </div>
                              
                              <div className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center space-x-1">
                                <button
                                  onClick={(e) => handleAutoTitle(session.id, e)}
                                  disabled={autoTitlingSession === session.id}
                                  className="p-1 text-gray-500 hover:text-purple-400 transition-colors"
                                  title="Auto-generate title"
                                >
                                  {autoTitlingSession === session.id ? (
                                    <div className="w-3 h-3 border border-purple-400 border-t-transparent rounded-full animate-spin" />
                                  ) : (
                                    <Sparkles className="w-3 h-3" />
                                  )}
                                </button>
                                <button
                                  onClick={(e) => handleEditSession(session.id, session.title || '', e)}
                                  className="p-1 text-gray-500 hover:text-blue-400 transition-colors"
                                  title="Edit title"
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={(e) => handleDeleteSession(session.id, e)}
                                  className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                                  title="Delete chat"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
              
              {/* User Section - Dark themed */}
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="p-4 border-t border-zinc-800/50"
              >
                {user && (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center min-w-0">
                      <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0">
                        {user.user_metadata?.avatar_url ? (
                          <img 
                            src={user.user_metadata.avatar_url} 
                            alt="Avatar" 
                            className="w-full h-full rounded-full object-cover" 
                          />
                        ) : (
                          <span className="text-white text-sm font-semibold">
                            {user.user_metadata?.name?.[0] || user.email?.[0] || 'U'}
                          </span>
                        )}
                      </div>
                      <div className="ml-3 min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {user.user_metadata?.name || user.email?.split('@')[0] || 'User'}
                        </p>
                        <p className="text-xs text-gray-400 truncate">
                          {user.email}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleSignOut}
                      className="p-2 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors flex-shrink-0"
                      title="Sign Out"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                    </button>
                  </div>
                )}
              </motion.div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
} 
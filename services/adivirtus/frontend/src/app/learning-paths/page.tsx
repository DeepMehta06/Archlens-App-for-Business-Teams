'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { useSearchParams, useRouter } from 'next/navigation'
import { Settings, Clock, Calendar, Bell, BookOpen, Target, Route } from 'lucide-react'
import { tw, components, utils, fonts } from '@/config/design-system'
import { PreferencesTab } from './components/PreferencesTab'
import { SkillGapsTab } from './components/SkillGapsTab'
import { LearningPathsTab } from './components/LearningPathsTab'
import { createClient } from '@/utils/supabase/client'

interface User {
  id: string
  email?: string
}

export default function PersonalizedLearningRoadmaps() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<string>('skill-gaps')
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Get initial tab and skill from URL parameters
  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab && ['preferences', 'skill-gaps', 'learning-paths'].includes(tab)) {
      setActiveTab(tab)
    }
  }, [searchParams])

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const supabase = createClient()
        const { data: { session }, error } = await supabase.auth.getSession()
        
        if (error) {
          console.error('Session error:', error)
          return
        }

        if (session?.user) {
          setUser(session.user)
        }
      } catch (error) {
        console.error('Error fetching user:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchUser()
  }, [])

  if (loading) {
    return (
      <div className={utils.cn('min-h-screen flex items-center justify-center', tw.bg.primary)} style={{ fontFamily: fonts.primary }}>
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className={tw.typography.bodyText}>Loading...</p>
        </div>
      </div>
    )
  }

  const tabs = [
    {
      id: 'preferences',
      name: 'Preferences',
      icon: <Settings className="h-4 w-4" />,
      displayName: 'Learning Preferences'
    },
    {
      id: 'skill-gaps',
      name: 'Skill Gaps',
      icon: <Target className="h-4 w-4" />,
      displayName: 'Skill Gaps'
    },
    {
      id: 'learning-paths',
      name: 'Learning Paths',
      icon: <Route className="h-4 w-4" />,
      displayName: 'Learning Paths'
    }
  ]

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId)
    // Update URL without page reload
    const newSearchParams = new URLSearchParams(searchParams.toString())
    newSearchParams.set('tab', tabId)
    router.push(`?${newSearchParams.toString()}`, { scroll: false })
  }

  const handleViewPaths = (skillId: string) => {
    setActiveTab('learning-paths')
    const newSearchParams = new URLSearchParams(searchParams.toString())
    newSearchParams.set('tab', 'learning-paths')
    newSearchParams.set('skill', skillId)
    router.push(`?${newSearchParams.toString()}`, { scroll: false })
  }

  return (
    <div
      className={utils.cn('w-full py-4 sm:py-6 lg:py-8 px-3 sm:px-4 lg:px-6', tw.bg.primary)}
      style={{ fontFamily: fonts.primary }}
    >
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 sm:mb-8 lg:mb-10"
        >
          <div className="flex flex-col gap-3 sm:gap-4 lg:gap-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
              <div className="flex-1 min-w-0">
                <h1 className={utils.cn(
                  tw.typography.mainHeading, 
                  'mb-2 text-2xl sm:text-3xl lg:text-4xl'
                )}>
                  Personalized Learning Roadmaps
                </h1>
                <p className={utils.cn(
                  tw.typography.bodyText, 
                  'text-sm sm:text-base max-w-full lg:max-w-3xl leading-relaxed'
                )}>
                  Customize your learning experience and create personalized roadmaps based on your preferences and skill gaps.
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Tab Navigation */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className={utils.cn('p-3 sm:p-4 lg:p-5 rounded-2xl mb-4 sm:mb-6', tw.bg.card, tw.border.primary)}
        >
          <div className="flex flex-col gap-4 sm:gap-0 sm:flex-row sm:items-center sm:justify-between">
            {/* Tab Buttons */}
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => handleTabChange(tab.id)}
                  className={utils.cn(
                    'px-2.5 sm:px-3 lg:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200',
                    'focus:outline-none focus:ring-2 focus:ring-blue-500/50',
                    activeTab === tab.id
                      ? `${tw.bgAccent.blue} ${tw.text.blue} ${tw.border.blue} border`
                      : `${tw.bg.nested} ${tw.text.secondary} ${tw.hover.subtle} border border-transparent hover:border-gray-700`
                  )}
                >
                  <span className="flex items-center gap-1.5 sm:gap-2">
                    <span className="flex-shrink-0">{tab.icon}</span>
                    <span className="truncate">{tab.displayName}</span>
                  </span>
                </button>
              ))}
            </div>

            {/* Status Indicator */}
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <div className={utils.cn('h-2 w-2 rounded-full', tw.bgAccent.emerald)}></div>
              <span className={tw.text.secondary}>Ready to Configure</span>
            </div>
          </div>
        </motion.div>

        {/* Tab Content */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="min-h-[600px]"
        >
          {activeTab === 'preferences' && user && (
            <PreferencesTab userId={user.id} />
          )}
          {activeTab === 'skill-gaps' && user && (
            <SkillGapsTab userId={user.id} onViewPaths={handleViewPaths} />
          )}
          {activeTab === 'learning-paths' && user && (
            <LearningPathsTab 
              userId={user.id} 
              selectedSkillId={searchParams.get('skill')} 
            />
          )}
        </motion.div>
      </div>
    </div>
  )
} 
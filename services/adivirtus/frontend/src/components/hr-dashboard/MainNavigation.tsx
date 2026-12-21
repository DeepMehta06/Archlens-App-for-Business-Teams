'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { tw, utils } from '@/config/design-system'

export type TabId = 'overview' | 'workforce' | 'analytics' | 'insights' | 'reports'

interface TabDefinition {
  id: TabId
  label: string
  description: string
  badge?: number
  color: string
}

interface MainNavigationProps {
  activeTab: TabId
  onTabChange: (tab: TabId) => void
  criticalAlertsCount?: number
  onGlobalSearch?: (query: string) => void
  onFilter?: () => void
  onExport?: () => void
  className?: string
}

const tabDefinitions: TabDefinition[] = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Executive dashboard and KPIs',
    color: '#3B82F6'
  },
  {
    id: 'workforce',
    label: 'Workforce',
    description: 'Employee directory and teams',
    color: '#10B981'
  },
  {
    id: 'analytics',
    label: 'Analytics',
    description: 'Skills and performance analytics',
    color: '#8B5CF6'
  },
  {
    id: 'insights',
    label: 'Insights',
    description: 'Gap analysis and recommendations',
    color: '#F59E0B'
  },
  {
    id: 'reports',
    label: 'Reports',
    description: 'Reports and data exports',
    color: '#EF4444'
  }
]

const containerVariants = {
  hidden: { opacity: 0, y: -10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.5,
      staggerChildren: 0.1
    }
  }
}

const tabVariants = {
  hidden: { opacity: 0, y: -5 },
  visible: { 
    opacity: 1, 
    y: 0,
    transition: { duration: 0.3 }
  }
}

export default function MainNavigation({ 
  activeTab, 
  onTabChange, 
  criticalAlertsCount,
  onGlobalSearch,
  onFilter,
  onExport,
  className 
}: MainNavigationProps) {
  const [showMobileMenu, setShowMobileMenu] = useState(false)

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className={utils.cn(
        "sticky top-0 z-50 mb-6 sm:mb-8",
        className
      )}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
        {/* Desktop Navigation */}
        <div className="hidden lg:flex items-center justify-center">
          <div className="flex items-center gap-2 p-3 rounded-2xl backdrop-blur-xl w-full"
               style={{ background: 'rgba(10, 10, 12, 0.7)' }}>
            {tabDefinitions.map((tab) => {
              const isActive = activeTab === tab.id
              
              return (
                <motion.button
                  key={tab.id}
                  variants={tabVariants}
                  onClick={() => onTabChange(tab.id)}
                  className={utils.cn(
                    "relative flex items-center justify-center px-4 py-3 rounded-xl transition-all duration-300 flex-1 min-w-0",
                    isActive
                      ? "text-white shadow-lg" 
                      : "text-gray-300 hover:text-white hover:scale-[1.02]"
                  )}
                  style={{
                    backgroundColor: isActive ? tab.color : 'transparent'
                  }}
                  whileHover={{ scale: isActive ? 1 : 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="text-center min-w-0 px-2">
                    <div className="text-sm font-medium truncate">{tab.label}</div>
                    <div className={utils.cn(
                      "text-xs truncate",
                      isActive ? "text-white/80" : "text-gray-400"
                    )}>
                      {tab.description}
                    </div>
                  </div>
                  
                  {/* Badge for critical alerts */}
                  {tab.id === 'insights' && criticalAlertsCount && criticalAlertsCount > 0 && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center flex-shrink-0"
                    >
                      {criticalAlertsCount > 9 ? '9+' : criticalAlertsCount}
                    </motion.div>
                  )}
                </motion.button>
              )
            })}
          </div>
        </div>

        {/* Tablet Navigation */}
        <div className="hidden md:flex lg:hidden items-center justify-center">
          <div className="flex items-center gap-1 p-2 rounded-xl backdrop-blur-xl w-full"
               style={{ background: 'rgba(10, 10, 12, 0.7)' }}>
            {tabDefinitions.map((tab) => {
              const isActive = activeTab === tab.id
              
              return (
                <motion.button
                  key={tab.id}
                  variants={tabVariants}
                  onClick={() => onTabChange(tab.id)}
                  className={utils.cn(
                    "relative flex flex-col items-center justify-center gap-1 px-2 py-3 rounded-lg transition-all duration-300 flex-1 min-w-0",
                    isActive
                      ? "text-white shadow-lg" 
                      : "text-gray-300 hover:text-white"
                  )}
                  style={{
                    backgroundColor: isActive ? tab.color : 'transparent'
                  }}
                  title={tab.description}
                >
                  <span className="text-xs font-medium truncate px-1">{tab.label}</span>
                  
                  {tab.id === 'insights' && criticalAlertsCount && criticalAlertsCount > 0 && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center"
                    >
                      {criticalAlertsCount > 9 ? '9+' : criticalAlertsCount}
                    </motion.div>
                  )}
                </motion.button>
              )
            })}
          </div>
        </div>

        {/* Mobile Navigation */}
        <div className="md:hidden">
          {/* Mobile Header */}
          <div className="flex items-center justify-center mb-4">
            <button
              onClick={() => setShowMobileMenu(!showMobileMenu)}
              className="flex items-center gap-3 px-6 py-3 rounded-xl backdrop-blur-sm text-white w-full justify-center"
              style={{ background: 'rgba(10, 10, 12, 0.7)' }}
            >
              {(() => {
                const activeTabDef = tabDefinitions.find(t => t.id === activeTab)
                return (
                  <>
                    <span className="font-medium" style={{ color: activeTabDef?.color }}>{activeTabDef?.label}</span>
                    <motion.div
                      animate={{ rotate: showMobileMenu ? 180 : 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </motion.div>
                  </>
                )
              })()}
            </button>
          </div>

          {/* Mobile Menu */}
          {showMobileMenu && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-2 p-3 rounded-xl backdrop-blur-xl mb-4"
              style={{ background: 'rgba(10, 10, 12, 0.7)' }}
            >
              {tabDefinitions.map((tab) => {
                const isActive = activeTab === tab.id
                
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      onTabChange(tab.id)
                      setShowMobileMenu(false)
                    }}
                    className={utils.cn(
                      "w-full flex items-center justify-between px-4 py-3 rounded-lg transition-all duration-200",
                      isActive
                        ? "text-white shadow-lg" 
                        : "text-gray-300 hover:text-white"
                    )}
                    style={{
                      backgroundColor: isActive ? tab.color : 'transparent'
                    }}
                  >
                    <div className="text-left flex-1 min-w-0">
                      <div className="font-medium truncate">{tab.label}</div>
                      <div className={utils.cn(
                        "text-xs truncate",
                        isActive ? "text-white/80" : "text-gray-400"
                      )}>
                        {tab.description}
                      </div>
                    </div>
                    
                    {tab.id === 'insights' && criticalAlertsCount && criticalAlertsCount > 0 && (
                      <div className="w-5 h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center flex-shrink-0">
                        {criticalAlertsCount > 9 ? '9+' : criticalAlertsCount}
                      </div>
                    )}
                  </button>
                )
              })}
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
  )
} 
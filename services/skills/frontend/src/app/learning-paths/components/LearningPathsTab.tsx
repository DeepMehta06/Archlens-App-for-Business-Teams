'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Route, Target, ArrowLeft, RefreshCw, CheckCircle, Clock, AlertCircle } from 'lucide-react'
import { tw, utils, fonts } from '@/config/design-system'
import { LearningPathFlow } from './LearningPathFlow'
import { NodeDetailSidebar } from './NodeDetailSidebar'
import { useLearningPathData } from '../hooks/useLearningPathData'

interface LearningPathsTabProps {
  userId: string
  selectedSkillId?: string | null
}

interface LearningPath {
  id: string
  skill_name: string
  skill_type: string
  gap_percentage: number
  node_count: number
  status: string
  generation_status?: string
  created_at: string
  nodes?: any[]
}

export function LearningPathsTab({ userId, selectedSkillId }: LearningPathsTabProps) {
  const [selectedPath, setSelectedPath] = useState<LearningPath | null>(null)
  const [selectedNode, setSelectedNode] = useState<any>(null)
  const [learningPaths, setLearningPaths] = useState<LearningPath[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const { pathData, pathLoading, pathError, refetchPath } = useLearningPathData(selectedPath?.id || null)

  useEffect(() => {
    loadLearningPaths()
  }, [userId])

  useEffect(() => {
    // If a specific skill is selected, find and select that path
    if (selectedSkillId && learningPaths.length > 0) {
      const path = learningPaths.find(p => p.skill_name === selectedSkillId)
      if (path) {
        setSelectedPath(path)
      }
    }
  }, [selectedSkillId, learningPaths])

  const loadLearningPaths = async () => {
    try {
      setLoading(true)
      setError(null)

      const response = await fetch('/api/learning-paths/', {
        headers: {
          'Authorization': `Bearer ${await getAuthToken()}`
        }
      })

      if (!response.ok) {
        throw new Error('Failed to load learning paths')
      }

      const data = await response.json()
      
      if (data.status === 'success' && Array.isArray(data.data)) {
        const paths = data.data.filter((path: any) => 
          path.status === 'ready' || path.status === 'completed'
        )
        setLearningPaths(paths)
      } else {
        setLearningPaths([])
      }
    } catch (err) {
      console.error('Error loading learning paths:', err)
      setError(err instanceof Error ? err.message : 'Failed to load learning paths')
    } finally {
      setLoading(false)
    }
  }

  const getAuthToken = async () => {
    const { createClient } = await import('@/utils/supabase/client')
    const supabase = createClient()
    const { data: { session } } = await supabase.auth.getSession()
    return session?.access_token || ''
  }

  const getSkillTypeConfig = (skillType: string) => {
    const configs = {
      technical_skills: {
        color: 'text-blue-400',
        bgColor: 'bg-blue-500/10',
        borderColor: 'border-blue-500/20',
        icon: <Target className="w-4 h-4" />,
        label: 'Technical'
      },
      soft_skills: {
        color: 'text-green-400',
        bgColor: 'bg-green-500/10',
        borderColor: 'border-green-500/20',
        icon: <CheckCircle className="w-4 h-4" />,
        label: 'Soft Skills'
      },
      domain_knowledge: {
        color: 'text-purple-400',
        bgColor: 'bg-purple-500/10',
        borderColor: 'border-purple-500/20',
        icon: <Route className="w-4 h-4" />,
        label: 'Domain Knowledge'
      },
      sop: {
        color: 'text-orange-400',
        bgColor: 'bg-orange-500/10',
        borderColor: 'border-orange-500/20',
        icon: <AlertCircle className="w-4 h-4" />,
        label: 'SOP'
      }
    }
    return configs[skillType as keyof typeof configs] || configs.technical_skills
  }

  const getStatusConfig = (status: string, generationStatus?: string) => {
    if (generationStatus === 'completed') {
      return {
        color: 'text-emerald-400',
        bgColor: 'bg-emerald-500/10',
        label: 'Content Ready'
      }
    }
    
    if (status === 'ready') {
      return {
        color: 'text-blue-400',
        bgColor: 'bg-blue-500/10',
        label: 'Metadata Ready'
      }
    }

    return {
      color: 'text-amber-400',
      bgColor: 'bg-amber-500/10',
      label: 'In Progress'
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="text-center space-y-4">
          <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto"></div>
          <div>
            <h3 className={utils.cn('text-lg font-semibold mb-2', tw.text.primary)}>
              Loading Learning Paths
            </h3>
            <p className={utils.cn('text-sm', tw.text.secondary)}>
              Fetching your personalized learning paths...
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
          <div>
            <h3 className={utils.cn('text-lg font-semibold mb-2', tw.text.primary)}>
              Unable to Load Learning Paths
            </h3>
            <p className={utils.cn('text-sm mb-4', tw.text.secondary)}>
              {error}
            </p>
            <button
              onClick={loadLearningPaths}
              className={utils.cn(
                'px-4 py-2 rounded-lg font-medium text-sm transition-colors',
                'bg-blue-600 hover:bg-blue-700 text-white'
              )}
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (learningPaths.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="text-center space-y-4">
          <Route className="w-12 h-12 text-gray-400 mx-auto" />
          <div>
            <h3 className={utils.cn('text-lg font-semibold mb-2', tw.text.primary)}>
              No Learning Paths Available
            </h3>
            <p className={utils.cn('text-sm', tw.text.secondary)}>
              Generate learning paths from your skill gaps to see them here.
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (selectedPath) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6"
      >
        {/* Header with Back Button */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSelectedPath(null)}
              className={utils.cn(
                'p-2 rounded-lg transition-colors',
                tw.bg.nested,
                tw.hover.subtle
              )}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className={utils.cn('text-xl font-semibold', tw.text.primary)}>
                {selectedPath.skill_name}
              </h2>
              <p className={utils.cn('text-sm', tw.text.secondary)}>
                Learning Path • {selectedPath.node_count} resources
              </p>
            </div>
          </div>
          
          <button
            onClick={refetchPath}
            disabled={pathLoading}
            className={utils.cn(
              'p-2 rounded-lg transition-colors',
              tw.bg.nested,
              tw.hover.subtle,
              pathLoading && 'opacity-50 cursor-not-allowed'
            )}
          >
            <RefreshCw className={utils.cn('w-4 h-4', pathLoading && 'animate-spin')} />
          </button>
        </div>

        {/* Learning Path Flow */}
        <div className="flex gap-6">
          <div className="flex-1">
            <LearningPathFlow
              pathData={pathData}
              loading={pathLoading}
              error={pathError}
              onNodeSelect={setSelectedNode}
              selectedNode={selectedNode}
            />
          </div>
          
          {/* Node Detail Sidebar */}
          {selectedNode && (
            <NodeDetailSidebar
              node={selectedNode}
              onClose={() => setSelectedNode(null)}
            />
          )}
        </div>
      </motion.div>
    )
  }

  // Learning Paths List View
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="text-center mb-8">
        <h2 className={utils.cn('text-2xl font-semibold mb-2', tw.text.primary)}>
          Your Learning Paths
        </h2>
        <p className={utils.cn('text-sm', tw.text.secondary)}>
          Select a learning path to explore its resources and track your progress
        </p>
      </div>

      {/* Learning Paths Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {learningPaths.map((path, index) => {
          const skillConfig = getSkillTypeConfig(path.skill_type)
          const statusConfig = getStatusConfig(path.status, path.generation_status)
          
          return (
            <motion.div
              key={path.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              whileHover={{ scale: 1.02 }}
              onClick={() => setSelectedPath(path)}
              className={utils.cn(
                'p-6 rounded-xl border backdrop-blur-sm transition-all duration-200 cursor-pointer',
                tw.bg.card,
                tw.border.primary,
                'hover:border-gray-600'
              )}
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className={utils.cn(
                    'p-1.5 rounded-lg',
                    skillConfig.bgColor,
                    skillConfig.borderColor,
                    'border'
                  )}>
                    <div className={skillConfig.color}>
                      {skillConfig.icon}
                    </div>
                  </div>
                  <span className={utils.cn(
                    'text-xs px-2 py-1 rounded-full',
                    skillConfig.bgColor,
                    skillConfig.color,
                    'font-medium'
                  )}>
                    {skillConfig.label}
                  </span>
                </div>
                
                <div className={utils.cn(
                  'text-xs px-2 py-1 rounded-full',
                  statusConfig.bgColor,
                  statusConfig.color,
                  'font-medium'
                )}>
                  {statusConfig.label}
                </div>
              </div>

              {/* Title */}
              <h3 className={utils.cn(
                'font-semibold text-lg mb-2',
                tw.text.primary
              )}>
                {path.skill_name}
              </h3>

              {/* Stats */}
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <p className={utils.cn('text-xs', tw.text.tertiary)}>
                    Resources
                  </p>
                  <p className={utils.cn('text-lg font-semibold', tw.typography.monoNumbers, tw.text.primary)}>
                    {path.node_count}
                  </p>
                </div>
                <div>
                  <p className={utils.cn('text-xs', tw.text.tertiary)}>
                    Gap
                  </p>
                  <p className={utils.cn('text-lg font-semibold', tw.typography.monoNumbers, 'text-orange-400')}>
                    {Math.round(path.gap_percentage)}%
                  </p>
                </div>
              </div>

              {/* Progress Indicator */}
              <div className="w-full bg-gray-800/50 rounded-full h-2">
                <div 
                  className="h-2 rounded-full bg-gradient-to-r from-blue-500 to-purple-500"
                  style={{ width: path.generation_status === 'completed' ? '100%' : '60%' }}
                />
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between mt-4">
                <span className={utils.cn('text-xs', tw.text.tertiary)}>
                  Created {new Date(path.created_at).toLocaleDateString()}
                </span>
                <div className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-gray-400" />
                  <span className={utils.cn('text-xs', tw.text.tertiary)}>
                    {path.node_count * 15}min
                  </span>
                </div>
              </div>
            </motion.div>
          )
        })}
      </div>
    </motion.div>
  )
} 
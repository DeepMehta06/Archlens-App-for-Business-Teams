'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Target, TrendingUp, Clock, AlertCircle, CheckCircle, XCircle, BookOpen, Route } from 'lucide-react'
import { tw, components, utils, fonts } from '@/config/design-system'
import { createClient } from '@/utils/supabase/client'
import { toast } from 'react-hot-toast'

interface SkillGapsTabProps {
  userId: string
  onViewPaths?: (skillId: string) => void
}

interface SkillGap {
  id: string
  name: string
  category: string
  skill_type: 'technical' | 'soft_skills' | 'domain_knowledge' | 'sop'
  competency: number
  competency_level: number
  gap_percentage: number
  root_problem: string
  assessment_type: string
  evidence: string
  description: string
}

interface GapAnalysisDashboard {
  technical_skill_gaps: SkillGap[]
  soft_skill_gaps: SkillGap[]
  domain_knowledge_gaps: SkillGap[]
  sop_skill_gaps: SkillGap[]
  summary: {
    total_skills: number
    technical_skills: number
    soft_skills: number
    domain_knowledge_skills: number
    sop_skills: number
    skills_with_gaps: number
    average_competency: number
  }
  generated_at: string
}

const skillTypeConfig = {
  technical: {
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
    icon: <TrendingUp className="w-4 h-4" />,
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

const ProgressBar = ({ current, target, label }: { current: number, target: number, label: string }) => {
  const percentage = Math.min((current / target) * 100, 100)
  const gapPercentage = Math.max(((target - current) / target) * 100, 0)
  
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <span className={utils.cn('text-xs', tw.text.secondary)}>{label}</span>
        <span className={utils.cn('text-xs', tw.typography.monoNumbers, tw.text.primary)}>
          {current}/{target}
        </span>
      </div>
      
      <div className="relative">
        <div className={utils.cn('w-full h-2 rounded-full', tw.bg.nested)}>
          <div 
            className="h-2 rounded-full transition-all duration-500 bg-gradient-to-r from-blue-500 to-blue-400"
            style={{ width: `${percentage}%` }}
          />
        </div>
        
        {gapPercentage > 0 && (
          <div className="mt-1 text-right">
            <span className={utils.cn('text-xs', tw.text.tertiary)}>
              Gap: {Math.round(gapPercentage)}%
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

const SkillGapCard = ({ skill, onGenerateMetadata, onGenerateContent, onViewPaths, isGenerating, hasMetadata, isGeneratingContent, hasContent }: { 
  skill: SkillGap, 
  onGenerateMetadata: (skillId: string) => void,
  onGenerateContent: (skillId: string) => void,
  onViewPaths?: (skillId: string) => void,
  isGenerating: boolean,
  hasMetadata: boolean,
  isGeneratingContent: boolean,
  hasContent: boolean
}) => {
  const config = skillTypeConfig[skill.skill_type]
  
  return (
    <motion.div
      whileHover={{ scale: 1.02 }}
      className={utils.cn(
        'p-4 rounded-xl border backdrop-blur-sm transition-all duration-200',
        tw.bg.card,
        tw.border.primary,
        'hover:border-gray-600'
      )}
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <div className={utils.cn(
                'p-1.5 rounded-lg',
                config.bgColor,
                config.borderColor,
                'border'
              )}>
                <div className={config.color}>
                  {config.icon}
                </div>
              </div>
              <span className={utils.cn(
                'text-xs px-2 py-1 rounded-full',
                config.bgColor,
                config.color,
                'font-medium'
              )}>
                {config.label}
              </span>
            </div>
            
            <h3 className={utils.cn(
              'font-semibold text-sm mb-1',
              tw.text.primary
            )}>
              {skill.name}
            </h3>
            
            {skill.description && (
              <p className={utils.cn(
                'text-xs leading-relaxed',
                tw.text.secondary
              )}>
                {skill.description}
              </p>
            )}
          </div>
        </div>
        
        {/* Progress Bar */}
        <ProgressBar 
          current={skill.competency}
          target={skill.competency_level}
          label="Current Competency"
        />
        
        {/* Root Problem */}
        {skill.root_problem && (
          <div className={utils.cn(
            'p-3 rounded-lg border-l-4 border-red-500/50',
            tw.bg.nested
          )}>
            <div className="flex items-start gap-2">
              <XCircle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className={utils.cn('text-xs font-medium mb-1', tw.text.primary)}>
                  Root Problem
                </p>
                <p className={utils.cn('text-xs leading-relaxed', tw.text.secondary)}>
                  {skill.root_problem}
                </p>
              </div>
            </div>
          </div>
        )}
        
        {/* Assessment Info */}
        <div className="flex items-center justify-between text-xs">
          <span className={utils.cn(tw.text.tertiary)}>
            Assessment: {skill.assessment_type}
          </span>
          <span className={utils.cn(
            'px-2 py-1 rounded-full',
            skill.gap_percentage > 50 ? 'bg-red-500/10 text-red-400' :
            skill.gap_percentage > 25 ? 'bg-orange-500/10 text-orange-400' :
            'bg-green-500/10 text-green-400',
            tw.typography.monoNumbers
          )}>
            {Math.round(skill.gap_percentage)}% gap
          </span>
        </div>

        {/* Generate Metadata/Content Buttons */}
        <div className="space-y-2">
          {!hasMetadata ? (
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={() => onGenerateMetadata(skill.id)}
              disabled={isGenerating}
              className={utils.cn(
                'w-full py-2.5 px-4 rounded-lg font-medium text-sm transition-all duration-200',
                'flex items-center justify-center gap-2',
                isGenerating 
                  ? 'bg-gray-500/20 text-gray-400 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg hover:shadow-xl'
              )}
            >
              {isGenerating ? (
                <>
                  <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
                  Generating Metadata...
                </>
              ) : (
                <>
                  <Target className="w-4 h-4" />
                  Generate Metadata
                </>
              )}
            </motion.button>
          ) : (
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={() => onGenerateContent(skill.id)}
              disabled={isGeneratingContent}
              className={utils.cn(
                'w-full py-2.5 px-4 rounded-lg font-medium text-sm transition-all duration-200',
                'flex items-center justify-center gap-2',
                isGeneratingContent 
                  ? 'bg-gray-500/20 text-gray-400 cursor-not-allowed'
                  : hasContent
                    ? 'bg-purple-600 hover:bg-purple-700 text-white shadow-lg hover:shadow-xl'
                    : 'bg-green-600 hover:bg-green-700 text-white shadow-lg hover:shadow-xl'
              )}
            >
              {isGeneratingContent ? (
                <>
                  <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
                  Generating Content...
                </>
              ) : hasContent ? (
                <>
                  <BookOpen className="w-4 h-4" />
                  View Learning Path
                </>
              ) : (
                <>
                  <BookOpen className="w-4 h-4" />
                  Generate Content
                </>
              )}
            </motion.button>
          )}
          
          {/* View Paths Button - Only show if content is generated */}
          {hasContent && onViewPaths && (
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={() => onViewPaths(skill.name)}
              className={utils.cn(
                'w-full py-2.5 px-4 rounded-lg font-medium text-sm transition-all duration-200',
                'flex items-center justify-center gap-2',
                'bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white shadow-lg hover:shadow-xl'
              )}
            >
              <Route className="w-4 h-4" />
              View Paths
            </motion.button>
          )}
        </div>
      </div>
    </motion.div>
  )
}

export function SkillGapsTab({ userId, onViewPaths }: SkillGapsTabProps) {
  const [gapAnalysis, setGapAnalysis] = useState<GapAnalysisDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeFilter, setActiveFilter] = useState<string>('all')
  const [generatingMetadata, setGeneratingMetadata] = useState<Set<string>>(new Set())
  const [skillsWithMetadata, setSkillsWithMetadata] = useState<Set<string>>(new Set())
  const [generatingContent, setGeneratingContent] = useState<Set<string>>(new Set())
  const [skillsWithContent, setSkillsWithContent] = useState<Set<string>>(new Set())
  const [pathIdMapping, setPathIdMapping] = useState<Map<string, string>>(new Map())

  useEffect(() => {
    loadSkillGaps()
  }, [userId])

  const checkMetadataStatus = async () => {
    try {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      
      if (!session) return

      // Get all learning path metadata for this user
      const response = await fetch('/api/learning-paths/', {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      })

      if (response.ok) {
        const data = await response.json()
        if (data.status === 'success' && Array.isArray(data.data)) {
          const skillIds = data.data
            .filter((path: any) => path.status === 'ready' || path.status === 'completed')
            .map((path: any) => path.skill_id)
          setSkillsWithMetadata(new Set(skillIds))
          
          // Also check for content generation status
          const skillsWithContentGenerated = data.data
            .filter((path: any) => path.generation_status === 'completed')
            .map((path: any) => path.skill_id)
          setSkillsWithContent(new Set(skillsWithContentGenerated))
          
          // Store path ID mapping for content generation
          const pathMapping = new Map()
          data.data.forEach((path: any) => {
            console.log('Mapping skill_id:', path.skill_id, 'to path id:', path.id)
            pathMapping.set(path.skill_id, path.id)
          })
          console.log('Updated path mapping:', pathMapping)
          setPathIdMapping(pathMapping)
        }
      }
    } catch (error) {
      console.error('Error checking metadata status:', error)
    }
  }

  const loadSkillGaps = async () => {
    try {
      setLoading(true)
      setError(null)

      const supabase = createClient()
      
      // First, get the user's completed baseline
      const { data: baselines, error: baselinesError } = await supabase
        .from('baseline_skill_matrix')
        .select('id, status, gap_analysis_dashboard')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .order('created_at', { ascending: false })
        .limit(1)

      if (baselinesError) {
        throw new Error(`Database error: ${baselinesError.message}`)
      }

      if (!baselines || baselines.length === 0) {
        setError('No completed skill assessments found. Please complete an assessment first.')
        return
      }

      const baseline = baselines[0]
      
      // Check if we have gap analysis dashboard data
      if (baseline.gap_analysis_dashboard) {
        setGapAnalysis(baseline.gap_analysis_dashboard)
      } else {
        // If no dashboard data, try to fetch from API
        const response = await fetch(`/api/gap-analysis/direct?baseline_id=${baseline.id}`)
        
        if (!response.ok) {
          throw new Error('Failed to fetch gap analysis data')
        }
        
        const data = await response.json()
        
        if (data.gap_analysis_dashboard) {
          setGapAnalysis(data.gap_analysis_dashboard)
        } else {
          setError('No skill gap analysis available. Please run a gap analysis first.')
        }
      }

      // Also check metadata status after loading gaps
      await checkMetadataStatus()
    } catch (err) {
      console.error('Error loading skill gaps:', err)
      setError(err instanceof Error ? err.message : 'Failed to load skill gaps')
      toast.error('Failed to load skill gaps')
    } finally {
      setLoading(false)
    }
  }

  const handleGenerateMetadata = async (skillId: string) => {
    try {
      console.log('Generating metadata for skill ID:', skillId)
      setGeneratingMetadata(prev => new Set(prev).add(skillId))
      
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      
      if (!session) {
        toast.error('Authentication required')
        return
      }

      const response = await fetch('/api/learning-paths/generate-metadata', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ skill_id: skillId })
      })

      console.log('Metadata generation response:', response.status)
      if (response.ok) {
        console.log('Response data:', await response.clone().json())
      }

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate metadata')
      }

      if (data.status === 'success') {
        toast.success('Learning path metadata generated successfully!')
        // Add skill to metadata set
        setSkillsWithMetadata(prev => new Set(prev).add(skillId))
        // Store the path ID mapping for content generation
        if (data.path_id) {
          setPathIdMapping(prev => new Map(prev).set(skillId, data.path_id))
        }
      } else if (data.status === 'exists') {
        toast.success('Learning path metadata already exists')
        // Add skill to metadata set
        setSkillsWithMetadata(prev => new Set(prev).add(skillId))
        // Store the path ID mapping for content generation
        if (data.path_id) {
          setPathIdMapping(prev => new Map(prev).set(skillId, data.path_id))
        }
      } else if (data.status === 'generating') {
        toast.success('Learning path metadata is being generated')
      }

    } catch (error) {
      console.error('Error generating metadata:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to generate metadata')
    } finally {
      setGeneratingMetadata(prev => {
        const newSet = new Set(prev)
        newSet.delete(skillId)
        return newSet
      })
    }
  }

  const handleGenerateContent = async (skillId: string) => {
    try {
      setGeneratingContent(prev => new Set(prev).add(skillId))
      
      console.log('Path ID mapping:', pathIdMapping)
      console.log('Looking for skill ID:', skillId)
      console.log('Available mappings:', Array.from(pathIdMapping.entries()))
      
      const pathId = pathIdMapping.get(skillId)
      if (!pathId) {
        console.error('Path ID not found for skill:', skillId)
        console.error('Current mapping:', pathIdMapping)
        
        // Try to refresh the metadata status before failing
        await checkMetadataStatus()
        const refreshedPathId = pathIdMapping.get(skillId)
        
        if (!refreshedPathId) {
          toast.error('Path ID not found. Please generate metadata first.')
          return
        }
        
        console.log('Found path ID after refresh:', refreshedPathId)
      }
      
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      
      if (!session) {
        toast.error('Authentication required')
        return
      }

      const finalPathId = pathId || pathIdMapping.get(skillId)
      console.log('Using path ID for content generation:', finalPathId)
      
      const response = await fetch(`/api/learning-paths/generate-content/${finalPathId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        }
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate content')
      }

      if (data.status === 'success' || data.status === 'partial_success') {
        toast.success('Learning path content generated successfully!')
        // Add skill to content set
        setSkillsWithContent(prev => new Set(prev).add(skillId))
      } else if (data.status === 'in_progress') {
        toast.success('Content generation is in progress')
      } else {
        toast.error(data.message || 'Content generation failed')
      }

    } catch (error) {
      console.error('Error generating content:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to generate content')
    } finally {
      setGeneratingContent(prev => {
        const newSet = new Set(prev)
        newSet.delete(skillId)
        return newSet
      })
    }
  }

  const getAllSkills = (): SkillGap[] => {
    if (!gapAnalysis) return []
    
    return [
      ...gapAnalysis.technical_skill_gaps,
      ...gapAnalysis.soft_skill_gaps,
      ...gapAnalysis.domain_knowledge_gaps,
      ...gapAnalysis.sop_skill_gaps
    ]
  }

  const getFilteredSkills = (): SkillGap[] => {
    const allSkills = getAllSkills()
    
    if (activeFilter === 'all') return allSkills
    
    return allSkills.filter(skill => skill.skill_type === activeFilter)
  }

  const getFilterStats = () => {
    if (!gapAnalysis) return {}
    
    return {
      all: getAllSkills().length,
      technical: gapAnalysis.technical_skill_gaps.length,
      soft_skills: gapAnalysis.soft_skill_gaps.length,
      domain_knowledge: gapAnalysis.domain_knowledge_gaps.length,
      sop: gapAnalysis.sop_skill_gaps.length
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className={tw.typography.bodyText}>Loading skill gaps...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="text-center space-y-4">
          <XCircle className="w-12 h-12 text-red-400 mx-auto" />
          <div>
            <h3 className={utils.cn('text-lg font-semibold mb-2', tw.text.primary)}>
              Unable to Load Skill Gaps
            </h3>
            <p className={utils.cn('text-sm mb-4', tw.text.secondary)}>
              {error}
            </p>
            <button
              onClick={loadSkillGaps}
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

  if (!gapAnalysis) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="text-center space-y-4">
          <Target className="w-12 h-12 text-gray-400 mx-auto" />
          <div>
            <h3 className={utils.cn('text-lg font-semibold mb-2', tw.text.primary)}>
              No Skill Gap Analysis Available
            </h3>
            <p className={utils.cn('text-sm', tw.text.secondary)}>
              Complete a skill assessment to see your skill gaps and improvement areas.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const filteredSkills = getFilteredSkills()
  const filterStats = getFilterStats()

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className={utils.cn(
            'text-2xl font-semibold mb-2',
            tw.text.primary
          )}>
            Skill Gaps Analysis
          </h2>
          <p className={utils.cn(
            'text-sm',
            tw.text.secondary
          )}>
            Identify areas for improvement and track your progress
          </p>
        </div>
        
        <div className="flex items-center gap-2 text-sm">
          <Clock className="w-4 h-4 text-gray-400" />
          <span className={tw.text.tertiary}>
            Last updated: {new Date(gapAnalysis.generated_at).toLocaleDateString()}
          </span>
        </div>
      </div>

      {/* Summary Stats */}
      <div className={utils.cn(
        'grid grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-xl',
        tw.bg.card,
        tw.border.primary,
        'border'
      )}>
        <div className="text-center">
          <div className={utils.cn(
            'text-2xl font-bold mb-1',
            tw.typography.monoNumbers,
            tw.text.primary
          )}>
            {gapAnalysis.summary.skills_with_gaps}
          </div>
          <p className={utils.cn('text-xs', tw.text.secondary)}>
            Skills with Gaps
          </p>
        </div>
        
        <div className="text-center">
          <div className={utils.cn(
            'text-2xl font-bold mb-1',
            tw.typography.monoNumbers,
            'text-blue-400'
          )}>
            {Math.round(gapAnalysis.summary.average_competency)}%
          </div>
          <p className={utils.cn('text-xs', tw.text.secondary)}>
            Avg Competency
          </p>
        </div>
        
        <div className="text-center">
          <div className={utils.cn(
            'text-2xl font-bold mb-1',
            tw.typography.monoNumbers,
            'text-green-400'
          )}>
            {gapAnalysis.summary.total_skills}
          </div>
          <p className={utils.cn('text-xs', tw.text.secondary)}>
            Total Skills
          </p>
        </div>
        
        <div className="text-center">
          <div className={utils.cn(
            'text-2xl font-bold mb-1',
            tw.typography.monoNumbers,
            'text-purple-400'
          )}>
            {Math.round((gapAnalysis.summary.skills_with_gaps / gapAnalysis.summary.total_skills) * 100)}%
          </div>
          <p className={utils.cn('text-xs', tw.text.secondary)}>
            Gap Coverage
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: 'All Skills', count: filterStats.all },
          { key: 'technical', label: 'Technical', count: filterStats.technical },
          { key: 'soft_skills', label: 'Soft Skills', count: filterStats.soft_skills },
          { key: 'domain_knowledge', label: 'Domain Knowledge', count: filterStats.domain_knowledge },
          { key: 'sop', label: 'SOP', count: filterStats.sop }
        ].map(filter => (
          <button
            key={filter.key}
            onClick={() => setActiveFilter(filter.key)}
            className={utils.cn(
              'px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200',
              'focus:outline-none focus:ring-2 focus:ring-blue-500/50',
              activeFilter === filter.key
                ? `${tw.bgAccent.blue} ${tw.text.blue} ${tw.border.blue} border`
                : `${tw.bg.nested} ${tw.text.secondary} ${tw.hover.subtle} border border-transparent hover:border-gray-700`
            )}
          >
            <span className="flex items-center gap-2">
              <span>{filter.label}</span>
                             {(filter.count || 0) > 0 && (
                 <span className={utils.cn(
                   'px-1.5 py-0.5 rounded-full text-xs',
                   tw.typography.monoNumbers,
                   activeFilter === filter.key
                     ? 'bg-blue-600 text-white'
                     : 'bg-gray-700 text-gray-300'
                 )}>
                   {filter.count || 0}
                 </span>
               )}
            </span>
          </button>
        ))}
      </div>

      {/* Skills Grid */}
      {filteredSkills.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredSkills.map((skill, index) => (
            <motion.div
              key={skill.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
            >
              <SkillGapCard 
                skill={skill} 
                onGenerateMetadata={() => {
                  console.log('Skill object:', skill)
                  console.log('Using skill name as identifier:', skill.name)
                  handleGenerateMetadata(skill.name)
                }}
                onGenerateContent={() => {
                  console.log('Content generation for skill object:', skill)
                  console.log('Using skill name as identifier:', skill.name)
                  handleGenerateContent(skill.name)
                }}
                onViewPaths={onViewPaths}
                isGenerating={generatingMetadata.has(skill.name)}
                hasMetadata={skillsWithMetadata.has(skill.name)}
                isGeneratingContent={generatingContent.has(skill.name)}
                hasContent={skillsWithContent.has(skill.name)}
              />
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <CheckCircle className="w-12 h-12 text-green-400 mx-auto mb-4" />
          <h3 className={utils.cn('text-lg font-semibold mb-2', tw.text.primary)}>
            No Skill Gaps Found
          </h3>
          <p className={utils.cn('text-sm', tw.text.secondary)}>
            {activeFilter === 'all' 
              ? "Great job! You don't have any significant skill gaps."
              : `No ${activeFilter.replace('_', ' ')} skill gaps found.`
            }
          </p>
        </div>
      )}
    </div>
  )
} 
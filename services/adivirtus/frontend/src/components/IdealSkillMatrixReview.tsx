'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { CheckCircle2, Brain, Code2, Users, BookOpen, Settings, Loader2, ArrowRight, Target, Plus, Search, X, Check } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/utils/supabase/client'
import { colors, fonts, tw, components, animations, utils } from '@/config/design-system'

interface SkillData {
  name: string
  competency_level: number
  description: string
  associated_metrics?: Array<{
    name: string
    importance: string
    description: string
  }>
  key_indicators?: string[]
  knowledge_areas?: string[]
  business_impact?: string
  procedural_requirements?: string[]
  compliance_requirements?: string[]
}

interface IdealSkillMatrix {
  technical_skills?: SkillData[]
  soft_skills?: SkillData[]
  domain_knowledge?: SkillData[]
  standard_operating_procedures?: SkillData[]
}

interface SkillOption {
  skill_id: string
  canonical_name: string
  category: string
  subcategory?: string
  description?: string
}

interface IdealSkillMatrixReviewProps {
  onContinueToTest: () => void
  userId: string
}

export default function IdealSkillMatrixReview({ onContinueToTest, userId }: IdealSkillMatrixReviewProps) {
  const [skillMatrix, setSkillMatrix] = useState<IdealSkillMatrix | null>(null)
  const [loading, setLoading] = useState(true)
  const [isStartingTest, setIsStartingTest] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // Skill addition states
  const [showAddSkillModal, setShowAddSkillModal] = useState(false)
  const [skillSearchQuery, setSkillSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SkillOption[]>([])
  const [selectedSkills, setSelectedSkills] = useState<SkillOption[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [isAddingSkills, setIsAddingSkills] = useState(false)
  const [addedSkills, setAddedSkills] = useState<SkillData[]>([])

  useEffect(() => {
    fetchIdealSkillMatrix()
  }, [userId])

  // Search skills when query changes
  useEffect(() => {
    const delayedSearch = setTimeout(() => {
      if (skillSearchQuery.trim().length >= 2) {
        searchSkills()
      } else {
        setSearchResults([])
      }
    }, 300)

    return () => clearTimeout(delayedSearch)
  }, [skillSearchQuery])

  const fetchIdealSkillMatrix = async () => {
    try {
      setLoading(true)
      const token = (await createClient().auth.getSession()).data.session?.access_token
      
      if (!token) {
        throw new Error('Authentication required')
      }

      // First, check if questions already exist for this user
      const supabase = createClient()
      const { data: sctData, error: sctError } = await supabase
        .from('sct_initial')
        .select('id, questions, answers')
        .eq('user_id', userId)
        .single()

      if (sctData) {
        // Check if user has already completed the assessment
        if (sctData.answers && Array.isArray(sctData.answers) && sctData.answers.length > 0) {
          console.log('User has already completed the assessment, checking for baseline...')
          
          // Check if baseline analysis exists
          const { data: baselineData } = await supabase
            .from('baseline_skill_matrix')
            .select('id')
            .eq('sct_initial_id', sctData.id)
            .single()
          
          if (baselineData) {
            toast.success('Assessment already completed! Redirecting to results...')
            // Redirect to results page instead of test
            window.location.href = `/skill-gap-analysis/${baselineData.id}`
            return
          } else {
            toast.info('Assessment completed, generating analysis...')
            // Could trigger baseline generation here if needed
          }
        }
        
        // Check if questions exist and are properly structured
        if (sctData.questions) {
          let hasValidQuestions = false
          
          if (sctData.questions.final_questions && Array.isArray(sctData.questions.final_questions) && sctData.questions.final_questions.length > 0) {
            hasValidQuestions = true
          } else if (sctData.questions.questions && Array.isArray(sctData.questions.questions) && sctData.questions.questions.length > 0) {
            hasValidQuestions = true
          } else if (Array.isArray(sctData.questions) && sctData.questions.length > 0) {
            hasValidQuestions = true
          }
          
          if (hasValidQuestions) {
            // Questions already exist and are valid, redirect to test immediately
            console.log('Valid questions already exist for user, redirecting to test...')
            toast.success('Questions are ready! Starting your assessment...')
            onContinueToTest()
            return
          } else {
            // Record exists but no valid questions - might still be generating
            console.log('sct_initial record exists but questions are empty or invalid, showing skill matrix for review...')
          }
        }
      }

      // If no questions exist, proceed with normal skill matrix loading
      const response = await fetch('/api/assessments/get-ideal-skill-matrix/', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        throw new Error(`Failed to fetch skill matrix: ${response.status}`)
      }

      const data = await response.json()
      setSkillMatrix(data.skill_matrix)
    } catch (error) {
      console.error('Error fetching skill matrix:', error)
      setError(error instanceof Error ? error.message : 'Failed to load skill matrix')
      toast.error('Failed to load skill matrix')
    } finally {
      setLoading(false)
    }
  }

  const searchSkills = async () => {
    try {
      setIsSearching(true)
      const token = (await createClient().auth.getSession()).data.session?.access_token
      
      if (!token) return

      const response = await fetch('/api/assessments/search-skills/', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: skillSearchQuery })
      })

      if (response.ok) {
        const data = await response.json()
        setSearchResults(data.skills || [])
      }
    } catch (error) {
      console.error('Error searching skills:', error)
    } finally {
      setIsSearching(false)
    }
  }

  const handleSkillSelection = (skill: SkillOption) => {
    const isSelected = selectedSkills.some(s => s.skill_id === skill.skill_id)
    
    if (isSelected) {
      setSelectedSkills(selectedSkills.filter(s => s.skill_id !== skill.skill_id))
    } else {
      setSelectedSkills([...selectedSkills, skill])
    }
  }

  const addSelectedSkills = async () => {
    if (selectedSkills.length === 0) return

    try {
      setIsAddingSkills(true)
      const token = (await createClient().auth.getSession()).data.session?.access_token
      
      if (!token) {
        throw new Error('Authentication required')
      }

      const response = await fetch('/api/assessments/add-skills-to-matrix/', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          skills: selectedSkills.map(skill => ({
            skill_id: skill.skill_id,
            skill_name: skill.canonical_name,
            category: skill.category,
            description: skill.description
          }))
        })
      })

      if (!response.ok) {
        throw new Error(`Failed to add skills: ${response.status}`)
      }

      const data = await response.json()
      
      if (data.success) {
        // Update skill matrix with new skills
        const newSkills = data.added_skills
        setAddedSkills(newSkills)
        
        // Update the skill matrix state
        const updatedMatrix = { ...skillMatrix }
        newSkills.forEach((skill: SkillData & { category: string }) => {
          const categoryKey = skill.category === 'technical_skills' ? 'technical_skills' :
                             skill.category === 'soft_skills' ? 'soft_skills' :
                             skill.category === 'domain_knowledge' ? 'domain_knowledge' :
                             'standard_operating_procedures'
          
          if (!updatedMatrix[categoryKey]) {
            updatedMatrix[categoryKey] = []
          }
          updatedMatrix[categoryKey]!.push(skill)
        })
        
        setSkillMatrix(updatedMatrix)
        setShowAddSkillModal(false)
        setSelectedSkills([])
        setSkillSearchQuery('')
        
        toast.success(`Successfully added ${newSkills.length} skill${newSkills.length > 1 ? 's' : ''} with AI-determined competency levels!`)
      } else {
        throw new Error(data.message || 'Failed to add skills')
      }
    } catch (error) {
      console.error('Error adding skills:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to add skills')
    } finally {
      setIsAddingSkills(false)
    }
  }

  const handleContinueToTest = async () => {
    try {
      setIsStartingTest(true)
      const token = (await createClient().auth.getSession()).data.session?.access_token
      
      if (!token) {
        throw new Error('Authentication required')
      }

      // Start question generation
      const response = await fetch('/api/assessments/start-question-generation/', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        const errorData = await response.json()
        // If questions already exist, that's fine - continue to test
        if (response.status === 400 && errorData.error?.includes('already generated')) {
          toast.info('Questions already generated. Continuing to test...')
          onContinueToTest()
          return
        }
        throw new Error(errorData.error || `Failed to start test generation: ${response.status}`)
      }

      toast.success('Test generation started! Please wait while we prepare your questions...')
      
      // Poll for question generation completion
      const pollInterval = 2000 // 2 seconds
      const maxAttempts = 60 // 2 minutes max wait time
      let attempts = 0
      
      const pollForQuestions = async (): Promise<boolean> => {
        try {
          attempts++
          
          // Check if questions are ready by querying sct_initial table
          const supabase = createClient()
          const { data: sctData, error: sctError } = await supabase
            .from('sct_initial')
            .select('id, questions')
            .eq('user_id', userId)
            .single()

          if (sctData && sctData.questions) {
            toast.success('Questions are ready! Starting your assessment...')
            onContinueToTest()
            return true
          }
          
          if (attempts >= maxAttempts) {
            throw new Error('Question generation is taking longer than expected. Please try again.')
          }
          
          // Continue polling
          setTimeout(async () => {
            if (!await pollForQuestions()) {
              // Continue polling if not ready
            }
          }, pollInterval)
          
          return false
        } catch (error) {
          console.error('Error polling for questions:', error)
          if (attempts >= maxAttempts) {
            throw error
          }
          
          // Continue polling on error (might be temporary)
          setTimeout(async () => {
            if (!await pollForQuestions()) {
              // Continue polling if not ready
            }
          }, pollInterval)
          
          return false
        }
      }
      
      // Start polling
      await pollForQuestions()
      
    } catch (error) {
      console.error('Error starting test generation:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to start test generation')
    } finally {
      setIsStartingTest(false)
    }
  }

  const getSkillCategoryIcon = (category: string) => {
    switch (category) {
      case 'technical_skills':
        return <Code2 className="w-5 h-5" />
      case 'soft_skills':
        return <Users className="w-5 h-5" />
      case 'domain_knowledge':
        return <Brain className="w-5 h-5" />
      case 'standard_operating_procedures':
        return <Settings className="w-5 h-5" />
      default:
        return <Target className="w-5 h-5" />
    }
  }

  const getSkillCategoryColor = (category: string) => {
    switch (category) {
      case 'technical_skills':
        return 'text-blue-400'
      case 'soft_skills':
        return 'text-green-400'
      case 'domain_knowledge':
        return 'text-purple-400'
      case 'standard_operating_procedures':
        return 'text-orange-400'
      default:
        return 'text-gray-400'
    }
  }

  const getSkillCategoryBg = (category: string) => {
    switch (category) {
      case 'technical_skills':
        return 'bg-blue-500/10'
      case 'soft_skills':
        return 'bg-green-500/10'
      case 'domain_knowledge':
        return 'bg-purple-500/10'
      case 'standard_operating_procedures':
        return 'bg-orange-500/10'
      default:
        return 'bg-gray-500/10'
    }
  }

  const getSkillCategoryTitle = (category: string) => {
    switch (category) {
      case 'technical_skills':
        return 'Technical Skills'
      case 'soft_skills':
        return 'Soft Skills'
      case 'domain_knowledge':
        return 'Domain Knowledge'
      case 'standard_operating_procedures':
        return 'Standard Operating Procedures'
      default:
        return category
    }
  }

  const getCompetencyLevel = (level: number) => {
    if (level >= 81) return { label: 'Expert', color: 'text-emerald-400', bg: 'bg-emerald-500/20' }
    if (level >= 61) return { label: 'Advanced', color: 'text-blue-400', bg: 'bg-blue-500/20' }
    if (level >= 31) return { label: 'Intermediate', color: 'text-yellow-400', bg: 'bg-yellow-500/20' }
    return { label: 'Beginner', color: 'text-gray-400', bg: 'bg-gray-500/20' }
  }

  if (loading) {
    return (
      <div className={utils.cn("min-h-screen flex items-center justify-center", tw.bg.primary)}>
        <div className="text-center space-y-6">
          <div className="w-16 h-16 rounded-full bg-blue-500/20 flex items-center justify-center mx-auto">
            <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
          </div>
          <div>
            <h2 className={utils.cn(tw.text.primary, "text-xl font-medium mb-2")}>
              Loading Your Ideal Skill Matrix
            </h2>
            <p className={utils.cn(tw.text.secondary, "text-base")}>
              Please wait while we prepare your personalized skill assessment...
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (error || !skillMatrix) {
    return (
      <div className={utils.cn("min-h-screen flex items-center justify-center", tw.bg.primary)}>
        <div className="text-center space-y-6 max-w-md">
          <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mx-auto">
            <BookOpen className="w-8 h-8 text-red-400" />
          </div>
          <div>
            <h2 className={utils.cn(tw.text.primary, "text-xl font-medium mb-2")}>
              Unable to Load Skill Matrix
            </h2>
            <p className={utils.cn(tw.text.secondary, "text-base mb-6")}>
              {error || 'No skill matrix found. Please complete the file upload process first.'}
            </p>
            <button
              onClick={() => window.location.reload()}
              className={utils.cn(
                "px-6 py-3 bg-blue-500 text-white rounded-xl font-medium transition-all",
                "hover:bg-blue-600 hover:shadow-lg hover:shadow-blue-500/25"
              )}
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    )
  }

  const totalSkills = Object.values(skillMatrix).reduce((total, skills) => {
    return total + (Array.isArray(skills) ? skills.length : 0)
  }, 0)

  return (
    <div className={utils.cn("min-h-screen", tw.bg.primary)} style={{ fontFamily: fonts.primary }}>
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-12"
        >
          <div className="w-16 h-16 rounded-full bg-blue-500/20 flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-8 h-8 text-blue-400" />
          </div>
          <h1 className={utils.cn(tw.text.primary, "text-3xl sm:text-4xl font-medium mb-4")}>
            Your Ideal Skill Matrix
          </h1>
          <p className={utils.cn(tw.text.secondary, "text-lg max-w-2xl mx-auto leading-relaxed mb-6")}>
            Based on your resume and job description analysis, we've identified <span className="text-blue-400 font-medium">{totalSkills} key skills</span> across multiple categories. You can add additional skills if needed.
          </p>
          
          {/* Add Skills Button */}
          <button
            onClick={() => setShowAddSkillModal(true)}
            className={utils.cn(
              "px-6 py-3 bg-gradient-to-r from-purple-500 to-blue-500 text-white rounded-xl font-medium transition-all",
              "hover:from-purple-600 hover:to-blue-600 hover:shadow-lg hover:shadow-purple-500/25",
              "flex items-center gap-2 mx-auto"
            )}
          >
            <Plus className="w-5 h-5" />
            Add More Skills
          </button>
        </motion.div>

        {/* Skill Categories */}
        <div className="space-y-8 mb-12">
          {Object.entries(skillMatrix).map(([categoryKey, skills], index) => {
            if (!Array.isArray(skills) || skills.length === 0) return null

            return (
              <motion.div
                key={categoryKey}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className="space-y-6"
              >
                {/* Category Header */}
                <div className="flex items-center gap-4">
                  <div className={utils.cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center",
                    getSkillCategoryBg(categoryKey)
                  )}>
                    <span className={getSkillCategoryColor(categoryKey)}>
                      {getSkillCategoryIcon(categoryKey)}
                    </span>
                  </div>
                  <div>
                    <h2 className={utils.cn(tw.text.primary, "text-2xl font-medium")}>
                      {getSkillCategoryTitle(categoryKey)}
                    </h2>
                    <p className={utils.cn(tw.text.secondary, "text-base")}>
                      {skills.length} skill{skills.length > 1 ? 's' : ''} identified
                    </p>
                  </div>
                </div>

                {/* Skills Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {skills.map((skill, skillIndex) => {
                    const competencyInfo = getCompetencyLevel(skill.competency_level)
                    const isNewlyAdded = addedSkills.some(s => s.name === skill.name)
                    
                    return (
                      <motion.div
                        key={skillIndex}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: (index * 0.1) + (skillIndex * 0.05) }}
                        className={utils.cn(
                          "p-6 rounded-2xl backdrop-blur-xl border transition-all duration-300",
                          isNewlyAdded ? "border-green-500/50 bg-green-500/5" : "border-white/10"
                        )}
                        style={{
                          background: isNewlyAdded ? 'rgba(34, 197, 94, 0.05)' : 'rgba(10, 10, 12, 0.7)',
                          backdropFilter: 'blur(20px)',
                        }}
                      >
                        <div className="space-y-4">
                          {/* Skill Header */}
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2">
                                <h3 className={utils.cn(tw.text.primary, "text-lg font-medium")}>
                                  {skill.name}
                                </h3>
                                {isNewlyAdded && (
                                  <span className="px-2 py-1 bg-green-500/20 text-green-400 text-xs rounded-lg font-medium">
                                    NEW
                                  </span>
                                )}
                              </div>
                              <p className={utils.cn(tw.text.secondary, "text-sm leading-relaxed")}>
                                {skill.description}
                              </p>
                            </div>
                            <div className={utils.cn(
                              "px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap",
                              competencyInfo.bg,
                              competencyInfo.color
                            )}>
                              {competencyInfo.label} ({skill.competency_level})
                            </div>
                          </div>

                          {/* Additional Details */}
                          {(skill.knowledge_areas && skill.knowledge_areas.length > 0) && (
                            <div>
                              <h4 className={utils.cn(tw.text.primary, "text-sm font-medium mb-2")}>
                                Knowledge Areas:
                              </h4>
                              <div className="flex flex-wrap gap-2">
                                {skill.knowledge_areas.slice(0, 3).map((area, idx) => (
                                  <span
                                    key={idx}
                                    className="px-2 py-1 bg-purple-500/20 text-purple-300 text-xs rounded-lg"
                                  >
                                    {area}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {(skill.key_indicators && skill.key_indicators.length > 0) && (
                            <div>
                              <h4 className={utils.cn(tw.text.primary, "text-sm font-medium mb-2")}>
                                Key Indicators:
                              </h4>
                              <div className="flex flex-wrap gap-2">
                                {skill.key_indicators.slice(0, 2).map((indicator, idx) => (
                                  <span
                                    key={idx}
                                    className="px-2 py-1 bg-green-500/20 text-green-300 text-xs rounded-lg"
                                  >
                                    {indicator}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {(skill.procedural_requirements && skill.procedural_requirements.length > 0) && (
                            <div>
                              <h4 className={utils.cn(tw.text.primary, "text-sm font-medium mb-2")}>
                                Procedural Requirements:
                              </h4>
                              <div className="flex flex-wrap gap-2">
                                {skill.procedural_requirements.slice(0, 2).map((req, idx) => (
                                  <span
                                    key={idx}
                                    className="px-2 py-1 bg-orange-500/20 text-orange-300 text-xs rounded-lg"
                                  >
                                    {req}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )
                  })}
                </div>
              </motion.div>
            )
          })}
        </div>

        {/* Continue Button */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="text-center"
        >
          <div className="space-y-6">
            <div className="p-6 rounded-2xl backdrop-blur-xl border border-blue-500/20"
                 style={{
                   background: 'rgba(59, 130, 246, 0.05)',
                   backdropFilter: 'blur(20px)',
                 }}>
              <h3 className={utils.cn(tw.text.primary, "text-xl font-medium mb-3")}>
                Ready to Begin Your Assessment?
              </h3>
              <p className={utils.cn(tw.text.secondary, "text-base leading-relaxed mb-6")}>
                Your personalized questions will be generated based on these {totalSkills} skills. 
                The assessment will evaluate your competency across all identified areas.
              </p>
              
              <button
                onClick={handleContinueToTest}
                disabled={isStartingTest}
                className={utils.cn(
                  "px-8 py-4 bg-blue-500 text-white rounded-2xl font-medium transition-all",
                  "hover:bg-blue-600 hover:shadow-lg hover:shadow-blue-500/25",
                  "disabled:opacity-50 disabled:cursor-not-allowed",
                  "flex items-center gap-3 mx-auto text-lg"
                )}
              >
                {isStartingTest ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Preparing Your Questions...
                  </>
                ) : (
                  <>
                    Continue to Test
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Add Skills Modal */}
      {showAddSkillModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-gray-900 rounded-2xl border border-white/10 w-full max-w-4xl max-h-[80vh] overflow-hidden"
          >
            <div className="p-6 border-b border-white/10">
              <div className="flex items-center justify-between">
                <h3 className={utils.cn(tw.text.primary, "text-xl font-medium")}>
                  Add Skills to Your Matrix
                </h3>
                <button
                  onClick={() => setShowAddSkillModal(false)}
                  className="p-2 text-gray-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className={utils.cn(tw.text.secondary, "text-sm mt-2")}>
                Search and select additional skills. AI will automatically determine appropriate competency levels based on your job description.
              </p>
            </div>

            <div className="p-6">
              {/* Search Input */}
              <div className="relative mb-6">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="text"
                  placeholder="Search for skills (e.g., Python, React, Communication)..."
                  value={skillSearchQuery}
                  onChange={(e) => setSkillSearchQuery(e.target.value)}
                  className={utils.cn(
                    "w-full pl-10 pr-4 py-3 bg-gray-800 border border-gray-700 rounded-xl",
                    "text-white placeholder-gray-400 focus:outline-none focus:border-blue-500",
                    "transition-colors"
                  )}
                />
                {isSearching && (
                  <Loader2 className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5 animate-spin" />
                )}
              </div>

              {/* Selected Skills */}
              {selectedSkills.length > 0 && (
                <div className="mb-6">
                  <h4 className={utils.cn(tw.text.primary, "text-sm font-medium mb-3")}>
                    Selected Skills ({selectedSkills.length})
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedSkills.map((skill) => (
                      <span
                        key={skill.skill_id}
                        className="px-3 py-1 bg-blue-500/20 text-blue-300 text-sm rounded-lg flex items-center gap-2"
                      >
                        {skill.canonical_name}
                        <button
                          onClick={() => handleSkillSelection(skill)}
                          className="text-blue-300 hover:text-white"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Search Results */}
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {searchResults.map((skill) => {
                  const isSelected = selectedSkills.some(s => s.skill_id === skill.skill_id)
                  
                  return (
                    <motion.div
                      key={skill.skill_id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className={utils.cn(
                        "p-4 rounded-xl border cursor-pointer transition-all",
                        isSelected 
                          ? "border-blue-500 bg-blue-500/10" 
                          : "border-gray-700 hover:border-gray-600 bg-gray-800/50"
                      )}
                      onClick={() => handleSkillSelection(skill)}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h5 className={utils.cn(tw.text.primary, "font-medium")}>
                              {skill.canonical_name}
                            </h5>
                            <span className="px-2 py-0.5 bg-gray-700 text-gray-300 text-xs rounded capitalize">
                              {skill.category.replace('_', ' ')}
                            </span>
                            {skill.subcategory && (
                              <span className="px-2 py-0.5 bg-gray-600 text-gray-300 text-xs rounded capitalize">
                                {skill.subcategory.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                          {skill.description && (
                            <p className={utils.cn(tw.text.secondary, "text-sm")}>
                              {skill.description}
                            </p>
                          )}
                        </div>
                        <div className={utils.cn(
                          "w-5 h-5 rounded-full border-2 flex items-center justify-center ml-3",
                          isSelected 
                            ? "border-blue-500 bg-blue-500" 
                            : "border-gray-600"
                        )}>
                          {isSelected && <Check className="w-3 h-3 text-white" />}
                        </div>
                      </div>
                    </motion.div>
                  )
                })}
                
                {skillSearchQuery.trim().length >= 2 && searchResults.length === 0 && !isSearching && (
                  <div className="text-center py-8">
                    <p className={utils.cn(tw.text.secondary, "text-base")}>
                      No skills found matching "{skillSearchQuery}"
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 border-t border-white/10 flex justify-end gap-3">
              <button
                onClick={() => setShowAddSkillModal(false)}
                className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={addSelectedSkills}
                disabled={selectedSkills.length === 0 || isAddingSkills}
                className={utils.cn(
                  "px-6 py-2 bg-blue-500 text-white rounded-xl font-medium transition-all",
                  "hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed",
                  "flex items-center gap-2"
                )}
              >
                {isAddingSkills ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Adding Skills...
                  </>
                ) : (
                  <>
                    Add {selectedSkills.length} Skill{selectedSkills.length !== 1 ? 's' : ''}
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  )
} 
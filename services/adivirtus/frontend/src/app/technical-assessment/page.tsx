'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Upload, FileText, Send, AlertCircle, Brain, CheckCircle2, ChartBar, Info, Type, X, CheckCircle, Award, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/utils/supabase/client'
import SkillCompetencyTest from '@/components/skill-competency/SkillCompetencyTest'
import IdealSkillMatrixReview from '@/components/IdealSkillMatrixReview'
import { useRouter } from 'next/navigation'
import { colors, fonts, tw, components, animations, utils } from '@/config/design-system'

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB in bytes
const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000'

export default function TechnicalAssessment() {
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [jobDescriptionFile, setJobDescriptionFile] = useState<File | null>(null)
  const [sopFile, setSopFile] = useState<File | null>(null)
  const [sopText, setSopText] = useState<string>('')
  const [sopMode, setSopMode] = useState<'upload' | 'text' | null>(null)
  const [domainKnowledgeFile, setDomainKnowledgeFile] = useState<File | null>(null)
  const [domainKnowledgeText, setDomainKnowledgeText] = useState<string>('')
  const [domainKnowledgeMode, setDomainKnowledgeMode] = useState<'upload' | 'text' | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [currentStep, setCurrentStep] = useState(1)
  const [hasSubmitted, setHasSubmitted] = useState(false)
  const [assessmentId, setAssessmentId] = useState<string | null>(null)
  const [isCreatingBaseline, setIsCreatingBaseline] = useState(false)
  const [skillAssessmentCompleted, setSkillAssessmentCompleted] = useState(false)
  const [showSkillMatrixReview, setShowSkillMatrixReview] = useState(false)
  const [isSkillMatrixReady, setIsSkillMatrixReady] = useState(false)
  const router = useRouter()

  // Check if user has already submitted and get user ID
  useEffect(() => {
    const checkUserStatus = async () => {
      try {
        const { data: { user } } = await createClient().auth.getUser()
        if (user?.id) {
          setUserId(user.id)
          
          // Check if user has already submitted
          const response = await fetch(`/api/assessments/check-submission?userId=${user.id}`, {
            method: 'GET',
            headers: {
              'Content-Type': 'application/json',
            },
          })
          
          if (!response.ok) {
            throw new Error(`Failed to check submission status: ${response.status}`)
          }
          
          const data = await response.json()
          
          if (data.hasSubmitted) {
            setHasSubmitted(true)
            setAssessmentId(data.id)
            
            // Check if ideal skill matrix is ready
            await checkSkillMatrixStatus()
            
            toast.info('You have already submitted your assessment')
          }

          // Check if skill assessment is completed
          const { data: sctData } = await createClient()
            .from('sct_initial')
            .select('answers')
            .eq('user_id', user.id)
            .single()
          
          if (sctData?.answers && sctData.answers.length > 0) {
            setSkillAssessmentCompleted(true)
          }
        }
      } catch (error) {
        console.error('Error checking submission status:', error)
        toast.error('Failed to check submission status')
      }
    }
    
    checkUserStatus()
  }, [])

  const checkSkillMatrixStatus = async () => {
    try {
      const token = (await createClient().auth.getSession()).data.session?.access_token
      
      if (!token) return
      
      const response = await fetch('/api/assessments/get-ideal-skill-matrix/', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      })
      
      if (response.ok) {
        setIsSkillMatrixReady(true)
        
        // Check if user should be in review step or test step
        const { data: sctData } = await createClient()
          .from('sct_initial')
          .select('id')
          .eq('user_id', userId)
          .single()
        
        if (sctData?.id) {
          // Questions already generated, go to step 2
          setCurrentStep(2)
        } else {
          // Show review step
          setShowSkillMatrixReview(true)
        }
      }
    } catch (error) {
      console.error('Error checking skill matrix status:', error)
    }
  }

  const validateFile = (file: File): boolean => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Please upload a PDF file')
      return false
    }
    if (file.size > MAX_FILE_SIZE) {
      toast.error('File size must be under 10MB')
      return false
    }
    return true
  }

  const handleResumeUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file && validateFile(file)) {
      setResumeFile(file)
      setError(null)
    }
  }

  const handleJobDescriptionUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file && validateFile(file)) {
      setJobDescriptionFile(file)
      setError(null)
    }
  }

  const handleSopUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file && validateFile(file)) {
      setSopFile(file)
      setSopMode('upload')
      setSopText('') // Clear text if uploading file
      setError(null)
    }
  }

  const handleSopText = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value
    
    // Set a reasonable character limit (e.g., 10,000 characters)
    if (value.length <= 10000) {
      setSopText(value)
      if (value.trim()) {
        setSopMode('text')
        setSopFile(null) // Clear file if typing text
      } else if (!value.trim()) {
        // If text is cleared, reset mode
        setSopMode(null)
      }
    } else {
      toast.error('SOP text must be under 10,000 characters')
    }
  }

  const clearSop = () => {
    setSopFile(null)
    setSopText('')
    setSopMode(null)
  }

  const handleDomainKnowledgeUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file && validateFile(file)) {
      setDomainKnowledgeFile(file)
      setDomainKnowledgeMode('upload')
      setDomainKnowledgeText('') // Clear text if uploading file
      setError(null)
    }
  }

  const handleDomainKnowledgeText = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value
    
    // Set a reasonable character limit (e.g., 10,000 characters)
    if (value.length <= 10000) {
      setDomainKnowledgeText(value)
      if (value.trim()) {
        setDomainKnowledgeMode('text')
        setDomainKnowledgeFile(null) // Clear file if typing text
      } else if (!value.trim()) {
        // If text is cleared, reset mode
        setDomainKnowledgeMode(null)
      }
    } else {
      toast.error('Domain knowledge text must be under 10,000 characters')
    }
  }

  const clearDomainKnowledge = () => {
    setDomainKnowledgeFile(null)
    setDomainKnowledgeText('')
    setDomainKnowledgeMode(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!userId) {
      toast.error('Please sign in to submit files')
      return
    }

    if (hasSubmitted) {
      toast.error('You have already submitted your assessment files')
      return
    }

    if (!resumeFile || !jobDescriptionFile) {
      toast.error('Please upload both resume and job description files')
      return
    }

    if (!validateFile(resumeFile) || !validateFile(jobDescriptionFile)) {
      return
    }

    // Validate SOP file if one is uploaded
    if (sopFile && !validateFile(sopFile)) {
      return
    }

    // Validate Domain Knowledge file if one is uploaded
    if (domainKnowledgeFile && !validateFile(domainKnowledgeFile)) {
      return
    }

    setIsUploading(true)

    try {
      const formData = new FormData()
      formData.append('resume', resumeFile)
      formData.append('job_description', jobDescriptionFile)
      formData.append('userId', userId)

      // Add SOP data if provided
      if (sopMode === 'upload' && sopFile) {
        formData.append('sop', sopFile)
        formData.append('sop_type', 'file')
      } else if (sopMode === 'text' && sopText.trim()) {
        formData.append('sop_text', sopText)
        formData.append('sop_type', 'text')
      }

      // Add Domain Knowledge data if provided
      if (domainKnowledgeMode === 'upload' && domainKnowledgeFile) {
        formData.append('domain_knowledge', domainKnowledgeFile)
        formData.append('domain_knowledge_type', 'file')
      } else if (domainKnowledgeMode === 'text' && domainKnowledgeText.trim()) {
        formData.append('domain_knowledge_text', domainKnowledgeText)
        formData.append('domain_knowledge_type', 'text')
      }

      // Use the backend URL from environment or default to localhost
      const response = await fetch(`${BACKEND_URL}/api/assessments/upload-technical-assessment/`, {
        method: 'POST',
        body: formData,
        headers: {
          'Authorization': `Bearer ${(await createClient().auth.getSession()).data.session?.access_token}`,
        },
      })

      const responseData = await response.text()
      
      if (!response.ok) {
        throw new Error(`Upload failed: ${response.status} - ${responseData}`)
      }

      let result
      try {
        result = JSON.parse(responseData)
      } catch (parseError) {
        console.error('Failed to parse JSON response:', responseData)
        throw new Error('Invalid response format from server')
      }

      if (!result.success) {
        throw new Error(result.message || 'Upload failed')
      }

      setAssessmentId(result.assessment_id)
      setHasSubmitted(true)
      
      toast.success('Documents uploaded successfully! Processing your skill matrix...')
      
      // Poll for skill matrix readiness
      setTimeout(async () => {
        await checkSkillMatrixStatus()
      }, 3000) // Give some time for processing

    } catch (error) {
      console.error('Upload error:', error)
      const errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred'
      setError(errorMessage)
      toast.error(errorMessage)
    } finally {
      setIsUploading(false)
    }
  }

  const handleViewResults = async () => {
    if (!assessmentId) {
      toast.error('No assessment ID found')
      return
    }

    setIsCreatingBaseline(true)
    try {
      // Create baseline first
      const baselineResponse = await fetch('/api/gap-analysis/check-baseline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sctInitialId: assessmentId }),
      })

      if (!baselineResponse.ok) {
        throw new Error('Failed to create baseline')
      }

      const baselineData = await baselineResponse.json()
      
      if (baselineData.baselineId) {
        router.push(`/skill-gap-analysis/${baselineData.baselineId}`)
      } else {
        throw new Error('No baseline ID returned')
      }
    } catch (error) {
      console.error('Error creating baseline:', error)
      toast.error('Failed to generate analysis results')
    } finally {
      setIsCreatingBaseline(false)
    }
  }

  const handleContinueToTest = () => {
    setShowSkillMatrixReview(false)
    setCurrentStep(2)
  }

  const StepHeader = () => (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4"
    >
      {/* Simple Title */}
      <div className="text-center">
        <motion.h1 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={utils.cn(
            'text-3xl sm:text-4xl font-light tracking-tight',
            tw.text.primary
          )}
        >
          Skill Assessment
        </motion.h1>
      </div>
    </motion.div>
  )

  // Show skill matrix review step
  if (showSkillMatrixReview && userId) {
    return (
      <IdealSkillMatrixReview 
        onContinueToTest={handleContinueToTest}
        userId={userId}
      />
    )
  }

  return (
    <div className={utils.cn("min-h-screen", tw.bg.primary)} style={{ fontFamily: fonts.primary }}>
      <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="max-w-6xl mx-auto mb-4 sm:mb-6">
          <StepHeader />
        </div>
        <div className="mt-4 sm:mt-6">
          <SkillCompetencyTest onCompleted={() => setSkillAssessmentCompleted(true)} />
          {skillAssessmentCompleted && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-8 flex justify-center"
            >
              <button
                onClick={handleViewResults}
                disabled={isCreatingBaseline}
                className={utils.cn(
                  "px-8 py-4 bg-blue-500 text-white rounded-2xl font-medium transition-all",
                  "hover:bg-blue-600 hover:shadow-lg hover:shadow-blue-500/25",
                  "disabled:opacity-50 disabled:cursor-not-allowed",
                  "flex items-center gap-3 text-base"
                )}
              >
                {isCreatingBaseline ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Generating Results...
                  </>
                ) : (
                  <>
                    <ChartBar className="w-5 h-5" />
                    View Analysis Results
                  </>
                )}
              </button>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  )
}
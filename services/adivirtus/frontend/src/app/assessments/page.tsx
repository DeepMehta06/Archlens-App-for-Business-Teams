'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { createClient } from '@/utils/supabase/client'
import assessmentData from './questions.json'
import QuestionWrapper from '@/components/assessment/questions/QuestionWrapper'
import { colors, fonts, tw, components, animations, utils } from '@/config/design-system'
import { CheckCircle, Info, Loader2, Clock, BarChart3, ChevronLeft, ChevronRight, Send, Target } from 'lucide-react'

interface Answer {
  questionId: string
  value: any
}

interface Question {
  id: string
  parameter?: string
  type: 'MCQ' | 'text' | 'image' | 'audio' | 'interactive'
  prompt: string
  options?: Array<{
    text: string
    value: any
  }>
  media?: {
    type: string
    url: string
    alt: string
  }
  presentation?: string
  reasoning?: string
}

interface AssessmentData {
  assessment: {
    title: string
    description: string
    questions: Question[]
    resources: Array<{
      id: string
      type: string
      url: string
      alt: string
      description: string
    }>
  }
}

export default function AssessmentPage() {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [startTime, setStartTime] = useState<Date | null>(null)
  const [elapsedTime, setElapsedTime] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [hasSubmitted, setHasSubmitted] = useState(false)
  
  const router = useRouter()

  const questions = assessmentData.assessment.questions
  const totalQuestions = questions.length
  const estimatedTimePerQuestion = 60

  useEffect(() => {
    if (hasSubmitted) {
      router.push('/onboarding-assessment-result')
    }
  }, [hasSubmitted, router])

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await createClient().auth.getSession()
      if (!session) {
        const currentPath = window.location.pathname
        router.push(`/auth/signin?redirect=${encodeURIComponent(currentPath)}`)
        return
      }
      setUser(session.user)

      const { data: existingAssessment } = await createClient().from('lsa_assessment')
        .select('*')
        .eq('user_id', session.user.id)
        .single()

      if (existingAssessment) {
        setHasSubmitted(true)
      }

      setAuthChecked(true)
    }
    
    checkAuth()

    const { data: authListener } = createClient().auth.onAuthStateChange((event, session) => {
      if (!session) {
        router.push('/auth/signin')
        return
      }
      setUser(session.user)
      setAuthChecked(true)
    })

    return () => {
      authListener?.subscription.unsubscribe()
    }
  }, [router])

  useEffect(() => {
    if (!startTime) {
      setStartTime(new Date())
    }

    const timer = setInterval(() => {
      if (startTime) {
        setElapsedTime(Math.floor((new Date().getTime() - startTime.getTime()) / 1000))
      }
    }, 1000)

    return () => clearInterval(timer)
  }, [startTime])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        if (currentQuestionIndex < totalQuestions - 1) {
          setCurrentQuestionIndex(prev => prev + 1);
        }
      } else if (event.key === 'ArrowLeft') {
        if (currentQuestionIndex > 0) {
          setCurrentQuestionIndex(prev => prev - 1);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [currentQuestionIndex, totalQuestions]);

  const handleAnswer = (questionId: string, value: any) => {
    setAnswers(prev => {
      const existingAnswer = prev.find(a => a.questionId === questionId)
      if (existingAnswer) {
        return prev.map(a => a.questionId === questionId ? { ...a, value } : a)
      }
      return [...prev, { questionId, value }]
    })
  }

  const handleNext = () => {
    const currentQuestion = questions[currentQuestionIndex]
    const currentAnswer = answers.find(a => a.questionId === currentQuestion.id)

    if (!currentAnswer || 
        currentAnswer.value === undefined || 
        currentAnswer.value === null || 
        (Array.isArray(currentAnswer.value) && currentAnswer.value.length === 0) || 
        (typeof currentAnswer.value === 'string' && currentAnswer.value.trim() === '')) {
      toast.error('Please answer the current question before proceeding')
      return
    }

    if (currentQuestionIndex < totalQuestions - 1) {
      setCurrentQuestionIndex(prev => prev + 1)
    }
  }

  const handlePrevious = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(prev => prev - 1)
    }
  }

  const handleSubmit = async () => {
    if (!user) {
      toast.error('Please sign in to submit your assessment')
      return
    }

    const allQuestionsAnswered = questions.every(question => 
      answers.some(answer => 
        answer.questionId === question.id && 
        answer.value !== undefined && 
        answer.value !== null && 
        !(Array.isArray(answer.value) && answer.value.length === 0) &&
        !(typeof answer.value === 'string' && answer.value.trim() === '')
      )
    )

    if (!allQuestionsAnswered) {
      toast.error('Please answer all questions before submitting')
      return
    }

    try {
      setIsSubmitting(true)
      
      const { data: existingAssessment, error: checkError } = await createClient().from('lsa_assessment')
        .select('id')
        .eq('user_id', user.id)
        .single()

      if (checkError && checkError.code !== 'PGRST116') {
        throw checkError
      }

      if (existingAssessment) {
        toast.error('You have already submitted this assessment')
        setHasSubmitted(true)
        return
      }

      const formattedAnswers = answers.reduce((acc, curr) => {
        const question = questions.find(q => q.id === curr.questionId);
        return {
          ...acc,
          [curr.questionId]: {
            value: curr.value,
            parameter: question?.parameter || 'unknown',
            questionType: question?.type || 'unknown',
            prompt: question?.prompt || 'unknown',
            timestamp: new Date().toISOString()
          }
        };
      }, {})

      console.log('Submitting formatted answers:', formattedAnswers);

      const submissionData = {
        user_id: user.id,
        answers: formattedAnswers,
        completed_at: new Date().toISOString(),
        time_taken: elapsedTime,
        is_completed: true,
        total_questions: totalQuestions,
        assessment_version: '1.0'
      }

      const { data, error: insertError } = await createClient().from('lsa_assessment')
        .insert([submissionData])
        .select()

      if (insertError) {
        console.error('Insert error details:', {
          code: insertError.code,
          message: insertError.message,
          details: insertError.details
        })
        throw new Error(`Failed to submit assessment: ${insertError.message}`)
      }

      console.log('Assessment submitted successfully:', data);
      
      try {
        const lsaResult = await createClient().from('lsa_result').insert([{
          user_id: user.id,
          assessment_id: data?.[0]?.id,
          interpreted_result: {
            status: 'pending',
            creation_timestamp: new Date().toISOString()
          }
        }]).select();
        
        console.log('Created initial LSA result:', lsaResult);
        
        const interpretResponse = await fetch('/api/assessments/interpret', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            userId: user.id,
            assessmentId: data?.[0]?.id
          })
        });
        
        if (!interpretResponse.ok) {
          console.warn('Failed to trigger interpretation, but continuing with success flow');
        } else {
          const interpretResult = await interpretResponse.json();
          console.log('Interpretation triggered:', interpretResult);
        }
      } catch (resultError) {
        console.error('Failed to create initial LSA result or trigger interpretation:', resultError);
      }
      
      setShowSuccessModal(true)
      setHasSubmitted(true)
      
      setTimeout(() => {
        router.push('/onboarding-assessment-result')
      }, 3000)

    } catch (error) {
      console.error('Submission error details:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to submit assessment. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = seconds % 60
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  const currentQuestion = questions[currentQuestionIndex]
  const isLastQuestion = currentQuestionIndex === totalQuestions - 1
  const currentAnswer = answers.find(a => a.questionId === currentQuestion.id)
  const canProceed = currentAnswer && currentAnswer.value && 
    !(Array.isArray(currentAnswer.value) && currentAnswer.value.length === 0) &&
    !(typeof currentAnswer.value === 'string' && currentAnswer.value.trim() === '')
  const progress = ((currentQuestionIndex + 1) / totalQuestions) * 100

  if (hasSubmitted) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center space-y-4 p-8 rounded-3xl backdrop-blur-xl bg-gray-900/70 border border-gray-800/50"
          style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}
        >
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto bg-blue-500/15 border border-blue-500/20">
            <Loader2 className="h-6 w-6 text-blue-400 animate-spin" />
          </div>
          <p className="text-gray-400 text-base">Redirecting to results...</p>
        </motion.div>
      </div>
    )
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center space-y-4 p-8 rounded-3xl backdrop-blur-xl bg-gray-900/70 border border-gray-800/50"
          style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}
        >
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto bg-blue-500/15 border border-blue-500/20">
            <Loader2 className="h-6 w-6 text-blue-400 animate-spin" />
          </div>
          <p className="text-gray-400 text-base">Loading assessment...</p>
        </motion.div>
      </div>
    )
  }

  if (!user) return null

  return (
    <div className="min-h-screen bg-black text-white" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>
      {/* Top Navigation Bar */}
      <div className="bg-black/95 backdrop-blur-sm border-b border-gray-800/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Left - App Logo and Title */}
            <div className="flex items-center space-x-3">
             
              <span className="text-lg font-normal text-white" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>Adivirtus AI Onboarding Assessment</span>
            </div>

            {/* Center - Question Progress */}
            <div className="flex items-center space-x-8">
              <div className="flex items-center space-x-2">
                <span className="text-2xl font-normal text-white" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>{currentQuestionIndex + 1}</span>
                <span className="text-gray-400" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>/</span>
                <span className="text-gray-400" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>{totalQuestions}</span>
              </div>
              
              <div className="flex items-center space-x-4">
                <div className="w-56 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full bg-gradient-to-r from-blue-500 to-blue-400 rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.5, ease: "easeOut" }}
                  />
                </div>
                <span className="text-sm text-blue-400 font-normal" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>100% Complete</span>
              </div>
            </div>

            {/* Right - Timer */}
            <div className="flex items-center space-x-2">
              <div className="flex items-center space-x-2 text-sm">
                <Clock className="w-4 h-4 text-red-500" />
                <span className="text-gray-400" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>Time Remaining</span>
              </div>
              <span className="text-red-500 font-mono font-normal" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>{formatTime(elapsedTime)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Question Header */}
        <div className="mb-8">
          <div className="inline-flex items-center px-4 py-2 rounded-full bg-blue-500/10 text-blue-400 text-sm font-normal border border-blue-500/20 mb-8" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>
            Question {currentQuestionIndex + 1}
          </div>
        </div>

        {/* Question Content */}
        <div className="mb-12">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentQuestionIndex}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4 }}
            >
              <QuestionWrapper
                question={currentQuestion as any}
                answer={currentAnswer?.value}
                onAnswer={handleAnswer}
              />
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Navigation */}
        <div className="flex items-center justify-between">
          <button
            onClick={handlePrevious}
            disabled={currentQuestionIndex === 0}
            className={`flex items-center space-x-2 px-8 py-3 rounded-2xl font-normal transition-all duration-300 ${
              currentQuestionIndex === 0
                ? "text-gray-500 bg-gray-900/50 cursor-not-allowed border border-gray-800"
                : "text-white bg-gray-900/80 hover:bg-gray-800/90 border border-gray-700/50 hover:border-gray-600/50 hover:shadow-lg hover:shadow-blue-500/5"
            }`}
            style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          
          {isLastQuestion ? (
            <button
              onClick={handleSubmit}
              disabled={!canProceed || isSubmitting}
              className={`flex items-center space-x-2 px-8 py-3 rounded-2xl font-normal transition-all duration-300 ${
                canProceed && !isSubmitting
                  ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white hover:from-blue-700 hover:to-blue-600 shadow-xl shadow-blue-500/25 hover:shadow-blue-500/40 transform hover:scale-105"
                  : "bg-gray-700/50 text-gray-400 cursor-not-allowed border border-gray-700"
              }`}
              style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <span>Complete Assessment</span>
                  <Send className="w-4 h-4" />
                </>
              )}
            </button>
          ) : (
            <button
              onClick={handleNext}
              disabled={!canProceed}
              className={`flex items-center space-x-2 px-8 py-3 rounded-2xl font-normal transition-all duration-300 ${
                canProceed
                  ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white hover:from-blue-700 hover:to-blue-600 shadow-xl shadow-blue-500/25 hover:shadow-blue-500/40 transform hover:scale-105"
                  : "bg-gray-700/50 text-gray-400 cursor-not-allowed border border-gray-700"
              }`}
              style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Success Modal */}
      <AnimatePresence>
        {showSuccessModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="max-w-md w-full p-8 rounded-3xl backdrop-blur-xl text-center space-y-6 bg-gray-900/95 border border-gray-800/50"
              style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}
            >
              <div className="w-20 h-20 rounded-3xl flex items-center justify-center mx-auto bg-emerald-500/15 border border-emerald-500/20">
                <CheckCircle className="w-10 h-10 text-emerald-400" />
              </div>
              <div>
                <h3 className="text-white text-2xl font-normal mb-3" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>Assessment Complete!</h3>
                <p className="text-gray-400 leading-relaxed" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>Your responses have been recorded and your personalized learning profile will be generated.</p>
              </div>
              <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20">
                <div className="flex items-center gap-3 justify-center">
                  <Info className="w-5 h-5 text-blue-400" />
                  <p className="text-gray-400 text-sm" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif', fontWeight: 400 }}>Redirecting to results in a moment...</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
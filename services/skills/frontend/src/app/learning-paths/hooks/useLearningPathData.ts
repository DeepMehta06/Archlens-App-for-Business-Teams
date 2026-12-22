import { useState, useEffect } from 'react'

interface PathNode {
  id: string
  node_number: number
  node_type: 'video' | 'audio' | 'document' | 'article'
  scope: string
  description: string
  gap_reduction_percentage: number
  estimated_duration_minutes?: number
  learning_objectives: string[]
  key_concepts: string[]
  status: 'pending' | 'generating' | 'ready' | 'failed'
}

interface PathData {
  id: string
  skill_name: string
  skill_type: string
  gap_percentage: number
  node_count: number
  status: string
  generation_status?: string
  nodes: PathNode[]
  learning_objectives?: string[]
  analysis_results?: any
}

export function useLearningPathData(pathId: string | null) {
  const [pathData, setPathData] = useState<PathData | null>(null)
  const [pathLoading, setPathLoading] = useState(false)
  const [pathError, setPathError] = useState<string | null>(null)

  const fetchPathData = async () => {
    if (!pathId) {
      setPathData(null)
      return
    }

    try {
      setPathLoading(true)
      setPathError(null)

      const { createClient } = await import('@/utils/supabase/client')
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      
      if (!session?.access_token) {
        throw new Error('No authentication token available')
      }

      const response = await fetch(`/api/learning-paths/${pathId}`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      })

      if (!response.ok) {
        throw new Error('Failed to fetch path data')
      }

      const data = await response.json()
      
      if (data.status === 'success') {
        setPathData(data.data)
      } else {
        throw new Error(data.message || 'Failed to load path data')
      }
    } catch (err) {
      console.error('Error fetching path data:', err)
      setPathError(err instanceof Error ? err.message : 'Failed to load path data')
    } finally {
      setPathLoading(false)
    }
  }

  useEffect(() => {
    fetchPathData()
  }, [pathId])

  const refetchPath = () => {
    fetchPathData()
  }

  return {
    pathData,
    pathLoading,
    pathError,
    refetchPath
  }
} 
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ pathId: string }> }
) {
  try {
    const supabase = await createClient()
    
    // Get the authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    
    if (authError || !user) {
      return NextResponse.json(
        { status: 'error', message: 'Unauthorized' },
        { status: 401 }
      )
    }

    const { pathId } = await params

    if (!pathId) {
      return NextResponse.json(
        { status: 'error', message: 'Path ID is required' },
        { status: 400 }
      )
    }

    // Fetch the learning path metadata
    const { data: pathData, error: pathError } = await supabase
      .from('learning_path_metadata')
      .select('*')
      .eq('id', pathId)
      .eq('user_id', user.id)
      .single()

    if (pathError) {
      console.error('Error fetching path metadata:', pathError)
      return NextResponse.json(
        { status: 'error', message: 'Failed to fetch learning path' },
        { status: 500 }
      )
    }

    if (!pathData) {
      return NextResponse.json(
        { status: 'error', message: 'Learning path not found' },
        { status: 404 }
      )
    }

    // Fetch the learning path nodes
    const { data: nodesData, error: nodesError } = await supabase
      .from('learning_path_nodes')
      .select('*')
      .eq('path_id', pathId)
      .order('node_number', { ascending: true })

    if (nodesError) {
      console.error('Error fetching path nodes:', nodesError)
      return NextResponse.json(
        { status: 'error', message: 'Failed to fetch learning path nodes' },
        { status: 500 }
      )
    }

    // Combine path data with nodes
    const completePathData = {
      ...pathData,
      nodes: nodesData || []
    }

    return NextResponse.json({
      status: 'success',
      data: completePathData
    })

  } catch (error) {
    console.error('Error in learning path fetch:', error)
    return NextResponse.json(
      { status: 'error', message: 'Internal server error' },
      { status: 500 }
    )
  }
} 
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'

export async function POST(request: NextRequest) {
  try {
    const { query } = await request.json()

    if (!query || query.trim().length < 2) {
      return NextResponse.json({ error: 'Query must be at least 2 characters' }, { status: 400 })
    }

    // Get user from Supabase auth
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Search skills in the skills_taxonomy table
    const { data: skills, error: searchError } = await supabase
      .from('skills_taxonomy')
      .select('skill_id, canonical_name, category, subcategory, description')
      .or(`canonical_name.ilike.%${query}%,description.ilike.%${query}%,aliases.cs.{${query}}`)
      .eq('status', 'active')
      .limit(20)
      .order('usage_count', { ascending: false })

    if (searchError) {
      console.error('Error searching skills:', searchError)
      return NextResponse.json({ error: 'Failed to search skills' }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true, 
      skills: skills || [],
      query 
    })

  } catch (error) {
    console.error('Error in search-skills endpoint:', error)
    return NextResponse.json({ 
      error: 'Internal server error' 
    }, { status: 500 })
  }
} 
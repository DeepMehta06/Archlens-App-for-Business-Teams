import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { Database } from '@/types/database.types'

// Default backend URL if environment variable is not set
const DEFAULT_BACKEND_URL = 'https://api.archlens.example'

function createSupabaseClient() {
  return async () => {
    const cookieStore = await cookies()
    return createServerClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          get(name: string) {
            return cookieStore.get(name)?.value
          },
          set(name: string, value: string, options: CookieOptions) {
            cookieStore.set({ name, value, ...options })
          },
          remove(name: string, options: CookieOptions) {
            cookieStore.delete({ name, ...options })
          },
        },
      }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    // Parse request data
    const data = await request.json()
    const userId = data.userId
    
    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { 
          status: 400,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          }
        }
      )
    }
    
    console.log(`Creating baseline for user: ${userId}`)
    
    // Initialize Supabase client with awaited cookies for Next.js 15 compatibility
    const supabase = await createSupabaseClient()()
    
    // Try to get the auth token from Authorization header first
    const authHeader = request.headers.get('Authorization')
    let accessToken: string | null = null
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      accessToken = authHeader.substring(7) // Remove "Bearer " prefix
      console.log(`Got access token from Authorization header: ${accessToken.substring(0, 10)}...`)
    }
    
    // Validate the token if we have one
    let user: any = null
    if (accessToken) {
      try {
        const { data: userData, error } = await supabase.auth.getUser(accessToken)
        if (!error && userData?.user) {
          user = userData.user
          console.log(`Authenticated user from token: ${user.id}`)
        } else if (error) {
          console.error('Error getting user from token:', error.message)
        }
      } catch (err) {
        console.error('Exception getting user from token:', err)
      }
    }
    
    // If no user from token, try session
    if (!user) {
      try {
        const { data: sessionData } = await supabase.auth.getSession()
        if (sessionData?.session) {
          accessToken = sessionData.session.access_token
          user = sessionData.session.user
          if (user) {
            console.log(`Authenticated user from session: ${user.id}`)
          }
        }
      } catch (err) {
        console.error('Error getting session:', err)
      }
    }
    
    // If still no user, return authentication error
    if (!user || !accessToken) {
      console.error('No authenticated user found')
      return NextResponse.json(
        { error: 'Authentication required' },
        { 
          status: 401,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          }
        }
      )
    }
    
    // Verify the backend URL is configured, use default if not set
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || DEFAULT_BACKEND_URL
    console.log(`Using backend URL: ${backendUrl}`)
    
    // Call the backend API to create the gap analysis
    try {
      const apiResponse = await fetch(`${backendUrl}/api/assessments/create-gap-analysis/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({ userId })
      })
      
      if (!apiResponse.ok) {
        let errorMessage = `Backend API error: ${apiResponse.status} ${apiResponse.statusText}`
        try {
          const errorData = await apiResponse.json()
          errorMessage = errorData.error || errorMessage
        } catch (err) {
          console.error('Failed to parse error response from backend:', err)
        }
        
        console.error(errorMessage)
        return NextResponse.json(
          { error: errorMessage },
          { 
            status: apiResponse.status,
            headers: {
              'Access-Control-Allow-Origin': '*',
              'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
              'Access-Control-Allow-Headers': 'Content-Type, Authorization'
            }
          }
        )
      }
      
      const responseData = await apiResponse.json()
      console.log('Gap analysis created successfully:', responseData.id)
      
      return NextResponse.json(responseData, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      })
    } catch (err) {
      console.error('Failed to call backend API:', err)
      return NextResponse.json(
        { error: 'Failed to connect to backend service' },
        { 
          status: 502,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          }
        }
      )
    }
  } catch (error) {
    console.error('Unhandled error in gap analysis creation:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : String(error) },
      { 
        status: 500,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    // Parse request body
    const data = await request.json()
    const baseline_id = data.baseline_id
    
    if (!baseline_id) {
      return NextResponse.json(
        { error: 'Baseline skill matrix ID is required' },
        { 
          status: 400,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          }
        }
      )
    }
    
    console.log(`PUT /api/gap-analysis - Starting gap analysis for baseline ID: ${baseline_id}`)
    
    // Initialize Supabase client with awaited cookies for Next.js 15 compatibility
    const supabase = await createSupabaseClient()()
    
    // Try to get the auth token from Authorization header first
    const authHeader = request.headers.get('Authorization')
    let accessToken: string | null = null
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      accessToken = authHeader.substring(7) // Remove "Bearer " prefix
      console.log(`Got access token from Authorization header: ${accessToken.substring(0, 10)}...`)
    }
    
    // Validate the token if we have one
    let user: any = null
    if (accessToken) {
      try {
        const { data: userData, error } = await supabase.auth.getUser(accessToken)
        if (!error && userData?.user) {
          user = userData.user
          console.log(`Authenticated user from token: ${user.id}`)
        } else if (error) {
          console.error('Error getting user from token:', error.message)
        }
      } catch (err) {
        console.error('Exception getting user from token:', err)
      }
    }
    
    // If no user from token, try session
    if (!user) {
      try {
        const { data: sessionData } = await supabase.auth.getSession()
        if (sessionData?.session) {
          accessToken = sessionData.session.access_token
          user = sessionData.session.user
          if (user) {
            console.log(`Authenticated user from session: ${user.id}`)
          }
        }
      } catch (err) {
        console.error('Error getting session:', err)
      }
    }
    
    // If still no user, return authentication error
    if (!user || !accessToken) {
      console.error('No authenticated user found')
      return NextResponse.json(
        { error: 'Authentication required' },
        { 
          status: 401,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          }
        }
      )
    }
    
    // Verify the backend URL is configured, use default if not set
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || DEFAULT_BACKEND_URL
    console.log(`Using backend URL: ${backendUrl}`)
    
    // Call the backend API to start the gap analysis
    try {
      const apiResponse = await fetch(`${backendUrl}/api/assessments/start-gap-analysis/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({ baseline_id })
      })
      
      if (!apiResponse.ok) {
        let errorMessage = `Backend API error: ${apiResponse.status} ${apiResponse.statusText}`
        try {
          const errorData = await apiResponse.json()
          errorMessage = errorData.error || errorMessage
        } catch (err) {
          console.error('Failed to parse error response from backend:', err)
        }
        
        console.error(errorMessage)
        return NextResponse.json(
          { error: errorMessage },
          { 
            status: apiResponse.status,
            headers: {
              'Access-Control-Allow-Origin': '*',
              'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
              'Access-Control-Allow-Headers': 'Content-Type, Authorization'
            }
          }
        )
      }
      
      const responseData = await apiResponse.json()
      console.log('Gap analysis started successfully:', responseData)
      
      return NextResponse.json(responseData, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      })
    } catch (err) {
      console.error('Failed to call backend API:', err)
      return NextResponse.json(
        { error: 'Failed to connect to backend service' },
        { 
          status: 502,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          }
        }
      )
    }
  } catch (error) {
    console.error('Unhandled error in gap analysis start:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : String(error) },
      { 
        status: 500,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      }
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const baseline_id = searchParams.get('baseline_id')
    
    if (!baseline_id) {
      return NextResponse.json(
        { error: 'Baseline ID is required' },
        { 
          status: 400,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          }
        }
      )
    }
    
    console.log(`GET /api/gap-analysis - Getting status for baseline ID: ${baseline_id}`)
    
    // Initialize Supabase client
    const supabase = await createSupabaseClient()()
    
    // Try to get the auth token from Authorization header first
    const authHeader = request.headers.get('Authorization')
    let accessToken: string | null = null
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      accessToken = authHeader.substring(7)
      console.log(`Got access token from Authorization header: ${accessToken.substring(0, 10)}...`)
    }
    
    // Validate the token if we have one
    let user: any = null
    if (accessToken) {
      try {
        const { data: userData, error } = await supabase.auth.getUser(accessToken)
        if (!error && userData?.user) {
          user = userData.user
          console.log(`Authenticated user from token: ${user.id}`)
        } else if (error) {
          console.error('Error getting user from token:', error.message)
        }
      } catch (err) {
        console.error('Exception getting user from token:', err)
      }
    }
    
    // If no user from token, try session
    if (!user) {
      try {
        const { data: sessionData } = await supabase.auth.getSession()
        if (sessionData?.session) {
          accessToken = sessionData.session.access_token
          user = sessionData.session.user
          if (user) {
            console.log(`Authenticated user from session: ${user.id}`)
          }
        }
      } catch (err) {
        console.error('Error getting session:', err)
      }
    }
    
    // If still no user, return authentication error
    if (!user || !accessToken) {
      console.error('No authenticated user found')
      return NextResponse.json(
        { error: 'Authentication required' },
        { 
          status: 401,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          }
        }
      )
    }
    
    // Verify the backend URL is configured
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || DEFAULT_BACKEND_URL
    console.log(`Using backend URL: ${backendUrl}`)
    
    // Call the backend API to get gap analysis status
    try {
      const apiResponse = await fetch(`${backendUrl}/api/assessments/gap-analysis-status/${baseline_id}/`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        }
      })
      
      if (!apiResponse.ok) {
        let errorMessage = `Backend API error: ${apiResponse.status} ${apiResponse.statusText}`
        try {
          const errorData = await apiResponse.json()
          errorMessage = errorData.error || errorMessage
        } catch (err) {
          console.error('Failed to parse error response from backend:', err)
        }
        
        console.error(errorMessage)
        return NextResponse.json(
          { error: errorMessage },
          { 
            status: apiResponse.status,
            headers: {
              'Access-Control-Allow-Origin': '*',
              'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
              'Access-Control-Allow-Headers': 'Content-Type, Authorization'
            }
          }
        )
      }
      
      const responseData = await apiResponse.json()
      console.log('Gap analysis status retrieved successfully:', responseData)
      
      return NextResponse.json(responseData, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      })
    } catch (err) {
      console.error('Failed to call backend API:', err)
      return NextResponse.json(
        { error: 'Failed to connect to backend service' },
        { 
          status: 502,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          }
        }
      )
    }
  } catch (error) {
    console.error('Unhandled error in gap analysis status check:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : String(error) },
      { 
        status: 500,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      }
    )
  }
}

export async function OPTIONS(request: NextRequest) {
  return NextResponse.json({}, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
  })
} 
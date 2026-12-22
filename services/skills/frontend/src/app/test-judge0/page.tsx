'use client'

import { useState } from 'react'
import { judge0Service } from '@/services/judge0'
import CodingEnvironment from '@/components/assessment/questions/CodingEnvironment'

export default function TestJudge0Page() {
  const [testResult, setTestResult] = useState('')
  const [code, setCode] = useState('')

  const testQuestion = {
    id: 'test-1',
    question: 'Write a function that returns "Hello, World!"',
    type: 'pure_coding' as const,
    language: 'python',
    code_template: '# Write your solution here\ndef hello_world():\n    pass\n\n# Test your solution\nif __name__ == "__main__":\n    result = hello_world()\n    print(result)',
    task_instruction: 'Create a function that returns the string "Hello, World!"',
    expected_output: 'Hello, World!'
  }

  const testConnectivity = async () => {
    try {
      setTestResult('Testing Judge0 connectivity...')
      const isConnected = await judge0Service.testConnection()
      
      if (isConnected) {
        setTestResult('✅ Judge0 is connected and working!')
        
        // Test actual code execution
        const result = await judge0Service.executeCode(
          'print("Judge0 integration successful!")',
          'python'
        )
        
        setTestResult(`✅ Judge0 execution test:\nOutput: ${result.stdout}\nStatus: ${result.status.description}\nTime: ${result.time}s`)
      } else {
        setTestResult('❌ Judge0 is not accessible. Make sure it\'s running on localhost:2358')
      }
    } catch (error) {
      setTestResult(`❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  return (
    <div className="min-h-screen bg-black text-white p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold mb-4">Judge0 Integration Test</h1>
          <p className="text-gray-400 mb-8">
            Test the Judge0 code execution service integration
          </p>
          
          <button
            onClick={testConnectivity}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors"
          >
            Test Judge0 Connectivity
          </button>
          
          {testResult && (
            <div className="mt-6 p-4 bg-zinc-900 rounded-lg">
              <pre className="text-sm whitespace-pre-wrap">{testResult}</pre>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <h2 className="text-2xl font-semibold">Interactive Coding Environment Test</h2>
          <p className="text-gray-400">
            This is how coding questions will appear in the technical assessment:
          </p>
          
          <CodingEnvironment
            question={testQuestion}
            onCodeChange={setCode}
          />
          
          {code && (
            <div className="mt-4 p-4 bg-zinc-900 rounded-lg">
              <h3 className="text-lg font-medium mb-2">Current Code:</h3>
              <pre className="text-sm bg-zinc-800 p-3 rounded overflow-x-auto">
                {code}
              </pre>
            </div>
          )}
        </div>

        <div className="bg-zinc-900 p-6 rounded-lg">
          <h3 className="text-lg font-semibold mb-4">Setup Instructions</h3>
          <div className="space-y-2 text-sm text-gray-300">
            <p>1. Make sure Judge0 is running:</p>
            <code className="block bg-zinc-800 p-2 rounded mt-1">
              cd ~/code/judge0-setup/judge0-v1.13.0 && docker compose ps
            </code>
            
            <p className="mt-4">2. Add to your .env.local file:</p>
            <code className="block bg-zinc-800 p-2 rounded mt-1">
              NEXT_PUBLIC_JUDGE0_URL=http://localhost:2358
            </code>
            
            <p className="mt-4">3. If Judge0 is not running, start it:</p>
            <code className="block bg-zinc-800 p-2 rounded mt-1">
              cd ~/code/judge0-setup/judge0-v1.13.0 && docker compose up -d
            </code>
          </div>
        </div>
      </div>
    </div>
  )
} 
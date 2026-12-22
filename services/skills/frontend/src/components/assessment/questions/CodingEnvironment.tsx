'use client'

import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Play, Terminal, Code, AlertCircle, CheckCircle2, Clock, RotateCcw, Copy, Settings, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { judge0Service, LANGUAGE_MAP } from '@/services/judge0'

interface CodingEnvironmentProps {
  question: {
    id: string;
    question: string;
    type: 'pure_coding' | 'debugging';
    language?: string;
    code_template?: string;
    code?: string; // For debugging questions
    task_instruction?: string;
    expected_behavior?: string;
    input_example?: string;
    expected_output?: string;
  };
  onCodeChange: (code: string) => void;
  initialCode?: string;
  disabled?: boolean;
}

interface ExecutionResult {
  status: {
    id: number;
    description: string;
  };
  stdout?: string;
  stderr?: string;
  compile_output?: string;
  time?: string;
  memory?: number;
}

export default function CodingEnvironment({ 
  question, 
  onCodeChange, 
  initialCode,
  disabled = false 
}: CodingEnvironmentProps) {
  const [code, setCode] = useState('')
  const [stdin, setStdin] = useState('')
  const [isExecuting, setIsExecuting] = useState(false)
  const [executionResult, setExecutionResult] = useState<ExecutionResult | null>(null)
  const [selectedLanguage, setSelectedLanguage] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [judge0Available, setJudge0Available] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Get available languages for this question
  const getAvailableLanguages = () => {
    const questionLang = question.language?.toLowerCase() || ''
    
    // If question specifies a language, prioritize it
    if (questionLang && LANGUAGE_MAP[questionLang]) {
      return [
        { id: questionLang, name: question.language || questionLang },
        { id: 'python', name: 'Python' },
        { id: 'javascript', name: 'JavaScript' },
        { id: 'java', name: 'Java' },
        { id: 'cpp', name: 'C++' },
        { id: 'typescript', name: 'TypeScript' },
      ].filter((lang, index, self) => 
        self.findIndex(l => l.id === lang.id) === index
      )
    }
    
    return [
      { id: 'python', name: 'Python' },
      { id: 'javascript', name: 'JavaScript' },
      { id: 'java', name: 'Java' },
      { id: 'cpp', name: 'C++' },
      { id: 'typescript', name: 'TypeScript' },
      { id: 'csharp', name: 'C#' },
      { id: 'go', name: 'Go' },
      { id: 'rust', name: 'Rust' },
    ]
  }

  // Initialize code and language when question changes
  useEffect(() => {
    const questionLang = question.language?.toLowerCase() || 'python'
    setSelectedLanguage(questionLang)
    
    let newInitialCode = ''
    
    if (question.type === 'debugging' && question.code) {
      // For debugging questions, use the buggy code
      newInitialCode = question.code
    } else if (question.code_template) {
      // For pure coding, use template if available
      newInitialCode = question.code_template
    } else {
      // Default templates based on language
      const templates: Record<string, string> = {
        python: '# Write your solution here\ndef solution():\n    pass\n\n# Test your solution\nif __name__ == "__main__":\n    result = solution()\n    print(result)',
        javascript: '// Write your solution here\nfunction solution() {\n    // Your code here\n}\n\n// Test your solution\nconsole.log(solution());',
        java: 'public class Main {\n    public static void main(String[] args) {\n        // Write your solution here\n        System.out.println("Hello World!");\n    }\n}',
        cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your solution here\n    cout << "Hello World!" << endl;\n    return 0;\n}',
        typescript: '// Write your solution here\nfunction solution(): any {\n    // Your code here\n}\n\n// Test your solution\nconsole.log(solution());',
      }
      newInitialCode = templates[questionLang] || templates.python
    }
    
    // Use initialCode prop if provided, otherwise use generated template
    const codeToSet = initialCode || newInitialCode
    setCode(codeToSet)
    
    // Call onCodeChange only once when question changes
    setTimeout(() => onCodeChange(codeToSet), 0)
  }, [question.id]) // Only question.id to prevent loops
  
  // Update code when initialCode prop changes (for loading saved answers)
  useEffect(() => {
    if (initialCode !== undefined && initialCode !== code) {
      setCode(initialCode)
    }
  }, [initialCode])

  // Check Judge0 availability
  useEffect(() => {
    const checkJudge0 = async () => {
      const available = await judge0Service.testConnection()
      setJudge0Available(available)
      if (!available) {
        toast.error('Code execution service is not available')
      }
    }
    checkJudge0()
  }, [])

  const handleCodeChange = (newCode: string) => {
    setCode(newCode)
    onCodeChange(newCode)
  }

  const executeCode = async () => {
    if (!judge0Available) {
      toast.error('Code execution service is not available')
      return
    }

    if (!code.trim()) {
      toast.error('Please write some code before executing')
      return
    }

    setIsExecuting(true)
    setExecutionResult(null)

    try {
      const result = await judge0Service.executeCode(code, selectedLanguage, stdin)
      setExecutionResult(result)
      
      if (result.status.id === 3) {
        toast.success('Code executed successfully!')
      } else {
        toast.warning(`Execution completed with status: ${result.status.description}`)
      }
    } catch (error) {
      console.error('Execution error:', error)
      toast.error('Failed to execute code')
      setExecutionResult({
        status: { id: 6, description: 'Internal Error' },
        stderr: error instanceof Error ? error.message : 'Unknown error occurred'
      })
    } finally {
      setIsExecuting(false)
    }
  }

  const resetCode = () => {
    const questionLang = question.language?.toLowerCase() || 'python'
    
    let resetCode = ''
    if (question.type === 'debugging' && question.code) {
      resetCode = question.code
    } else if (question.code_template) {
      resetCode = question.code_template
    }
    
    setCode(resetCode)
    onCodeChange(resetCode)
    setExecutionResult(null)
    toast.info('Code reset to original')
  }

  const copyCode = () => {
    navigator.clipboard.writeText(code)
    toast.success('Code copied to clipboard')
  }

  const getStatusColor = (statusId: number) => {
    switch (statusId) {
      case 3: return 'text-green-400' // Accepted
      case 4: return 'text-red-400'   // Wrong Answer
      case 5: return 'text-red-400'   // Time Limit Exceeded
      case 6: return 'text-red-400'   // Compilation Error
      case 11: return 'text-red-400'  // Runtime Error
      case 12: return 'text-red-400'  // Runtime Error (NZEC)
      case 13: return 'text-red-400'  // Runtime Error (Other)
      default: return 'text-yellow-400'
    }
  }

  const getStatusIcon = (statusId: number) => {
    switch (statusId) {
      case 3: return <CheckCircle2 className="w-4 h-4 text-green-400" />
      default: return <AlertCircle className="w-4 h-4 text-red-400" />
    }
  }

  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 overflow-hidden">
      {/* Header */}
      <div className="bg-zinc-800/50 px-4 py-3 border-b border-zinc-700">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Code className="w-5 h-5 text-blue-400" />
            <span className="text-white font-medium">
              {question.type === 'debugging' ? 'Debug the Code' : 'Code Solution'}
            </span>
            <span className="text-xs px-2 py-1 rounded bg-blue-500/20 text-blue-400">
              {selectedLanguage}
            </span>
          </div>
          
          <div className="flex items-center gap-2">
            {/* Language Selector */}
            <select
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              disabled={disabled}
              className="bg-zinc-700 text-white text-sm px-3 py-1 rounded border border-zinc-600 focus:border-blue-500 focus:outline-none disabled:opacity-50"
            >
              {getAvailableLanguages().map(lang => (
                <option key={lang.id} value={lang.id}>{lang.name}</option>
              ))}
            </select>
            
            {/* Actions */}
            <button
              onClick={copyCode}
              disabled={disabled}
              className="p-2 rounded hover:bg-zinc-700 text-gray-400 hover:text-white transition-colors disabled:opacity-50"
              title="Copy Code"
            >
              <Copy className="w-4 h-4" />
            </button>
            
            <button
              onClick={resetCode}
              disabled={disabled}
              className="p-2 rounded hover:bg-zinc-700 text-gray-400 hover:text-white transition-colors disabled:opacity-50"
              title="Reset Code"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            
            <button
              onClick={executeCode}
              disabled={disabled || isExecuting || !judge0Available}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:opacity-50 text-white rounded transition-colors"
            >
              {isExecuting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Running...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Run Code
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Code Editor */}
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={code}
          onChange={(e) => handleCodeChange(e.target.value)}
          disabled={disabled}
          className="w-full h-80 p-4 bg-zinc-900 text-white font-mono text-sm resize-none focus:outline-none disabled:opacity-50"
          placeholder="Write your code here..."
          spellCheck={false}
        />
        
        {/* Line numbers simulation */}
        <div className="absolute left-0 top-0 p-4 pointer-events-none">
          <div className="flex flex-col text-gray-500 font-mono text-sm leading-5">
            {code.split('\n').map((_, index) => (
              <span key={index} className="block">
                {(index + 1).toString().padStart(2, ' ')}
              </span>
            ))}
          </div>
        </div>
        
        <style jsx>{`
          textarea {
            padding-left: 3rem;
          }
        `}</style>
      </div>

      {/* Input Section */}
      {(question.input_example || stdin) && (
        <div className="border-t border-zinc-700 p-4">
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Input (stdin)
          </label>
          <textarea
            value={stdin}
            onChange={(e) => setStdin(e.target.value)}
            disabled={disabled}
            className="w-full h-20 p-3 bg-zinc-800 text-white font-mono text-sm border border-zinc-600 rounded focus:border-blue-500 focus:outline-none disabled:opacity-50"
            placeholder={question.input_example || "Enter input for your program..."}
          />
        </div>
      )}

      {/* Execution Result */}
      <AnimatePresence>
        {executionResult && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="border-t border-zinc-700"
          >
            <div className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <Terminal className="w-4 h-4 text-gray-400" />
                <span className="text-sm font-medium text-gray-300">Execution Result</span>
                <div className="flex items-center gap-1">
                  {getStatusIcon(executionResult.status.id)}
                  <span className={`text-sm ${getStatusColor(executionResult.status.id)}`}>
                    {executionResult.status.description}
                  </span>
                </div>
                {executionResult.time && (
                  <div className="flex items-center gap-1 ml-auto">
                    <Clock className="w-3 h-3 text-gray-500" />
                    <span className="text-xs text-gray-500">{executionResult.time}s</span>
                  </div>
                )}
              </div>

              {/* Output */}
              {executionResult.stdout && (
                <div className="mb-3">
                  <h4 className="text-xs font-medium text-green-400 mb-1">Output:</h4>
                  <pre className="bg-zinc-800 p-3 rounded text-sm text-white font-mono whitespace-pre-wrap overflow-x-auto">
                    {executionResult.stdout}
                  </pre>
                </div>
              )}

              {/* Compilation Output */}
              {executionResult.compile_output && (
                <div className="mb-3">
                  <h4 className="text-xs font-medium text-yellow-400 mb-1">Compilation:</h4>
                  <pre className="bg-zinc-800 p-3 rounded text-sm text-yellow-200 font-mono whitespace-pre-wrap overflow-x-auto">
                    {executionResult.compile_output}
                  </pre>
                </div>
              )}

              {/* Error Output */}
              {executionResult.stderr && (
                <div className="mb-3">
                  <h4 className="text-xs font-medium text-red-400 mb-1">Error:</h4>
                  <pre className="bg-zinc-800 p-3 rounded text-sm text-red-200 font-mono whitespace-pre-wrap overflow-x-auto">
                    {executionResult.stderr}
                  </pre>
                </div>
              )}

              {/* Expected Output (if available) */}
              {question.expected_output && (
                <div>
                  <h4 className="text-xs font-medium text-blue-400 mb-1">Expected Output:</h4>
                  <pre className="bg-zinc-800 p-3 rounded text-sm text-blue-200 font-mono whitespace-pre-wrap overflow-x-auto">
                    {question.expected_output}
                  </pre>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Question Instructions */}
      {(question.task_instruction || question.expected_behavior) && (
        <div className="border-t border-zinc-700 p-4 bg-zinc-800/30">
          {question.task_instruction && (
            <div className="mb-2">
              <h4 className="text-sm font-medium text-blue-400 mb-1">Task:</h4>
              <p className="text-sm text-gray-300">{question.task_instruction}</p>
            </div>
          )}
          
          {question.expected_behavior && (
            <div>
              <h4 className="text-sm font-medium text-green-400 mb-1">Expected Behavior:</h4>
              <p className="text-sm text-gray-300">{question.expected_behavior}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
} 
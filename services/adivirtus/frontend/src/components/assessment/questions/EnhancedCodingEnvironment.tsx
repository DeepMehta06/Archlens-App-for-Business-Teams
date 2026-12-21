'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Play, Terminal, Code, AlertCircle, CheckCircle2, Clock, RotateCcw, 
  Copy, Settings, Loader2, PanelLeftClose, PanelLeftOpen, Maximize2, 
  Minimize2, ChevronDown, ChevronUp, FileText, Target, Lightbulb,
  Monitor, Smartphone, Split, Palette
} from 'lucide-react'
import { toast } from 'sonner'
import dynamic from 'next/dynamic'
import { judge0Service, LANGUAGE_MAP } from '@/services/judge0'

// Dynamic import for Monaco Editor (SSR compatibility)
const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div className="h-full bg-zinc-900 flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
    </div>
  )
})

interface EnhancedCodingEnvironmentProps {
  question: {
    id: string;
    question: string;
    type: 'pure_coding' | 'debugging';
    language?: string;
    code_template?: string;
    code?: string;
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

// Monaco language mapping
const MONACO_LANGUAGE_MAP: Record<string, string> = {
  'python': 'python',
  'javascript': 'javascript',
  'typescript': 'typescript',
  'java': 'java',
  'cpp': 'cpp',
  'c': 'c',
  'csharp': 'csharp',
  'go': 'go',
  'rust': 'rust',
  'php': 'php',
  'ruby': 'ruby',
  'swift': 'swift',
  'kotlin': 'kotlin',
  'scala': 'scala',
  'sql': 'sql',
  'html': 'html',
  'css': 'css',
  'json': 'json',
  'xml': 'xml',
  'yaml': 'yaml'
}

export default function EnhancedCodingEnvironment({ 
  question, 
  onCodeChange, 
  initialCode,
  disabled = false 
}: EnhancedCodingEnvironmentProps) {
  const [code, setCode] = useState('')
  const [stdin, setStdin] = useState('')
  const [isExecuting, setIsExecuting] = useState(false)
  const [executionResult, setExecutionResult] = useState<ExecutionResult | null>(null)
  const [selectedLanguage, setSelectedLanguage] = useState('')
  const [isQuestionPanelCollapsed, setIsQuestionPanelCollapsed] = useState(false)
  const [isResultsPanelCollapsed, setIsResultsPanelCollapsed] = useState(true)
  const [isFullScreen, setIsFullScreen] = useState(false)
  const [editorTheme, setEditorTheme] = useState('vs-dark')
  const [fontSize, setFontSize] = useState(14)
  const [judge0Available, setJudge0Available] = useState(false)
  const [editorSettings, setEditorSettings] = useState({
    minimap: true,
    wordWrap: 'on' as 'on' | 'off',
    lineNumbers: 'on' as 'on' | 'off',
    formatOnSave: true
  })

  const editorRef = useRef<any>(null)

  // Get available languages for this question
  const getAvailableLanguages = () => {
    const questionLang = question.language?.toLowerCase() || ''
    
    const languages = [
      { id: 'python', name: 'Python', icon: '🐍' },
      { id: 'javascript', name: 'JavaScript', icon: '🟨' },
      { id: 'typescript', name: 'TypeScript', icon: '🔷' },
      { id: 'java', name: 'Java', icon: '☕' },
      { id: 'cpp', name: 'C++', icon: '⚡' },
      { id: 'c', name: 'C', icon: '🔧' },
      { id: 'csharp', name: 'C#', icon: '💜' },
      { id: 'go', name: 'Go', icon: '🐹' },
      { id: 'rust', name: 'Rust', icon: '🦀' },
      { id: 'php', name: 'PHP', icon: '🐘' },
      { id: 'ruby', name: 'Ruby', icon: '💎' },
      { id: 'swift', name: 'Swift', icon: '🍃' },
    ]
    
    // If question specifies a language, move it to the front
    if (questionLang && LANGUAGE_MAP[questionLang]) {
      const questionLanguage = languages.find(lang => lang.id === questionLang)
      if (questionLanguage) {
        return [questionLanguage, ...languages.filter(lang => lang.id !== questionLang)]
      }
    }
    
    return languages
  }

  // Initialize code and language when question changes
  useEffect(() => {
    const questionLang = question.language?.toLowerCase() || 'python'
    setSelectedLanguage(questionLang)
    
    let newInitialCode = ''
    
    if (question.type === 'debugging' && question.code) {
      newInitialCode = question.code
    } else if (question.code_template) {
      newInitialCode = question.code_template
    } else {
      // Default templates based on language
      const templates: Record<string, string> = {
        python: '# Write your solution here\ndef solution():\n    """\n    TODO: Implement your solution\n    """\n    pass\n\n# Test your solution\nif __name__ == "__main__":\n    result = solution()\n    print(result)',
        javascript: '// Write your solution here\nfunction solution() {\n    // TODO: Implement your solution\n    return null;\n}\n\n// Test your solution\nconsole.log(solution());',
        java: 'public class Main {\n    /**\n     * TODO: Implement your solution\n     */\n    public static void main(String[] args) {\n        // Write your solution here\n        System.out.println("Hello World!");\n    }\n}',
        cpp: '#include <iostream>\n#include <vector>\n#include <string>\nusing namespace std;\n\nint main() {\n    // TODO: Write your solution here\n    cout << "Hello World!" << endl;\n    return 0;\n}',
        typescript: '// Write your solution here\nfunction solution(): any {\n    // TODO: Implement your solution\n    return null;\n}\n\n// Test your solution\nconsole.log(solution());',
        csharp: 'using System;\n\nclass Program {\n    static void Main() {\n        // TODO: Write your solution here\n        Console.WriteLine("Hello World!");\n    }\n}',
        go: 'package main\n\nimport "fmt"\n\nfunc main() {\n    // TODO: Write your solution here\n    fmt.Println("Hello World!")\n}',
        rust: 'fn main() {\n    // TODO: Write your solution here\n    println!("Hello World!");\n}'
      }
      newInitialCode = templates[questionLang] || templates.python
    }
    
    const codeToSet = initialCode || newInitialCode
    setCode(codeToSet)
    setTimeout(() => onCodeChange(codeToSet), 0)
  }, [question.id])
  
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

  const handleCodeChange = useCallback((newCode: string | undefined) => {
    if (newCode !== undefined) {
      setCode(newCode)
      onCodeChange(newCode)
    }
  }, [onCodeChange])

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
    setIsResultsPanelCollapsed(false)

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

  const formatCode = () => {
    if (editorRef.current) {
      editorRef.current.getAction('editor.action.formatDocument').run()
      toast.success('Code formatted')
    }
  }

  const getStatusColor = (statusId: number) => {
    switch (statusId) {
      case 3: return 'text-green-400'
      case 4: return 'text-red-400'
      case 5: return 'text-red-400'
      case 6: return 'text-red-400'
      case 11: return 'text-red-400'
      case 12: return 'text-red-400'
      case 13: return 'text-red-400'
      default: return 'text-yellow-400'
    }
  }

  const getStatusIcon = (statusId: number) => {
    switch (statusId) {
      case 3: return <CheckCircle2 className="w-4 h-4 text-green-400" />
      default: return <AlertCircle className="w-4 h-4 text-red-400" />
    }
  }

  const monacoLanguage = MONACO_LANGUAGE_MAP[selectedLanguage] || 'plaintext'

  return (
    <div className={`${isFullScreen ? 'fixed inset-0 z-50' : 'relative'} bg-zinc-900 border border-zinc-800 overflow-hidden ${isFullScreen ? '' : 'rounded-xl'}`}>
      <div className="h-full flex flex-col">
        {/* Header */}
        <div className="bg-zinc-800/50 px-4 py-3 border-b border-zinc-700 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Code className="w-5 h-5 text-blue-400" />
              <span className="text-white font-medium">
                {question.type === 'debugging' ? 'Debug the Code' : 'Code Solution'}
              </span>
              <span className="text-xs px-2 py-1 rounded bg-blue-500/20 text-blue-400 flex items-center gap-1">
                {getAvailableLanguages().find(lang => lang.id === selectedLanguage)?.icon}
                {selectedLanguage}
              </span>
            </div>
            
            <div className="flex items-center gap-2">
              {/* Question Panel Toggle */}
              <button
                onClick={() => setIsQuestionPanelCollapsed(!isQuestionPanelCollapsed)}
                className="p-2 rounded hover:bg-zinc-700 text-gray-400 hover:text-white transition-colors"
                title={isQuestionPanelCollapsed ? "Show Question" : "Hide Question"}
              >
                {isQuestionPanelCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>

              {/* Language Selector */}
              <select
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                disabled={disabled}
                className="bg-zinc-700 text-white text-sm px-3 py-1 rounded border border-zinc-600 focus:border-blue-500 focus:outline-none disabled:opacity-50"
              >
                {getAvailableLanguages().map(lang => (
                  <option key={lang.id} value={lang.id}>
                    {lang.icon} {lang.name}
                  </option>
                ))}
              </select>
              
              {/* Font Size Controls */}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setFontSize(Math.max(10, fontSize - 1))}
                  className="p-1 rounded hover:bg-zinc-700 text-gray-400 hover:text-white text-xs"
                  title="Decrease Font Size"
                >
                  A-
                </button>
                <span className="text-xs text-gray-400 px-1">{fontSize}</span>
                <button
                  onClick={() => setFontSize(Math.min(24, fontSize + 1))}
                  className="p-1 rounded hover:bg-zinc-700 text-gray-400 hover:text-white text-xs"
                  title="Increase Font Size"
                >
                  A+
                </button>
              </div>

              {/* Actions */}
              <button
                onClick={formatCode}
                disabled={disabled}
                className="p-2 rounded hover:bg-zinc-700 text-gray-400 hover:text-white transition-colors disabled:opacity-50"
                title="Format Code"
              >
                <FileText className="w-4 h-4" />
              </button>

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
                onClick={() => setIsFullScreen(!isFullScreen)}
                className="p-2 rounded hover:bg-zinc-700 text-gray-400 hover:text-white transition-colors"
                title={isFullScreen ? "Exit Full Screen" : "Full Screen"}
              >
                {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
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

        {/* Main Content Area */}
        <div className="flex-1 flex min-h-0">
          {/* Question Panel */}
          <AnimatePresence>
            {!isQuestionPanelCollapsed && (
              <motion.div
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: '35%', opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="border-r border-zinc-700 bg-zinc-800/30 overflow-hidden"
              >
                <div className="h-full overflow-y-auto p-4">
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-lg font-semibold text-white mb-2 flex items-center gap-2">
                        <Target className="w-5 h-5 text-blue-400" />
                        Problem Statement
                      </h3>
                      <p className="text-gray-300 leading-relaxed">{question.question}</p>
                    </div>

                    {question.task_instruction && (
                      <div>
                        <h4 className="text-sm font-medium text-blue-400 mb-2 flex items-center gap-2">
                          <Lightbulb className="w-4 h-4" />
                          Task Instructions
                        </h4>
                        <p className="text-sm text-gray-300 bg-zinc-800/50 p-3 rounded-lg">
                          {question.task_instruction}
                        </p>
                      </div>
                    )}
                    
                    {question.expected_behavior && (
                      <div>
                        <h4 className="text-sm font-medium text-green-400 mb-2">Expected Behavior</h4>
                        <p className="text-sm text-gray-300 bg-zinc-800/50 p-3 rounded-lg">
                          {question.expected_behavior}
                        </p>
                      </div>
                    )}

                    {question.input_example && (
                      <div>
                        <h4 className="text-sm font-medium text-amber-400 mb-2">Example Input</h4>
                        <pre className="text-sm text-gray-300 bg-zinc-800 p-3 rounded-lg font-mono">
                          {question.input_example}
                        </pre>
                      </div>
                    )}

                    {question.expected_output && (
                      <div>
                        <h4 className="text-sm font-medium text-purple-400 mb-2">Expected Output</h4>
                        <pre className="text-sm text-gray-300 bg-zinc-800 p-3 rounded-lg font-mono">
                          {question.expected_output}
                        </pre>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Code Editor Area */}
          <div className="flex-1 flex flex-col min-h-0">
            {/* Monaco Editor */}
            <div className="flex-1 min-h-0">
              <MonacoEditor
                height="100%"
                language={monacoLanguage}
                theme={editorTheme}
                value={code}
                onChange={handleCodeChange}
                onMount={(editor) => {
                  editorRef.current = editor
                }}
                options={{
                  fontSize,
                  fontFamily: "'JetBrains Mono', 'Consolas', 'Monaco', monospace",
                  minimap: { enabled: editorSettings.minimap },
                  wordWrap: editorSettings.wordWrap,
                  lineNumbers: editorSettings.lineNumbers,
                  automaticLayout: true,
                  scrollBeyondLastLine: false,
                  readOnly: disabled,
                  suggestOnTriggerCharacters: true,
                  quickSuggestions: {
                    other: true,
                    comments: true,
                    strings: true
                  },
                  acceptSuggestionOnEnter: 'on',
                  tabCompletion: 'on',
                  bracketPairColorization: { enabled: true },
                  guides: {
                    bracketPairs: 'active',
                    indentation: true
                  },
                  renderWhitespace: 'selection',
                  showFoldingControls: 'always',
                  folding: true,
                  foldingStrategy: 'indentation'
                }}
              />
            </div>

            {/* Input Section */}
            {(question.input_example || stdin) && (
              <div className="border-t border-zinc-700 p-4 bg-zinc-800/30">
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

            {/* Execution Results */}
            <AnimatePresence>
              {executionResult && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: isResultsPanelCollapsed ? 60 : 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="border-t border-zinc-700 bg-zinc-800/50 overflow-hidden"
                >
                  {/* Results Header */}
                  <div className="p-4 border-b border-zinc-700">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Terminal className="w-4 h-4 text-gray-400" />
                        <span className="text-sm font-medium text-gray-300">Execution Result</span>
                        <div className="flex items-center gap-1">
                          {getStatusIcon(executionResult.status.id)}
                          <span className={`text-sm ${getStatusColor(executionResult.status.id)}`}>
                            {executionResult.status.description}
                          </span>
                        </div>
                        {executionResult.time && (
                          <div className="flex items-center gap-1 ml-2">
                            <Clock className="w-3 h-3 text-gray-500" />
                            <span className="text-xs text-gray-500">{executionResult.time}s</span>
                          </div>
                        )}
                      </div>
                      
                      <button
                        onClick={() => setIsResultsPanelCollapsed(!isResultsPanelCollapsed)}
                        className="p-1 rounded hover:bg-zinc-700 text-gray-400 hover:text-white transition-colors"
                      >
                        {isResultsPanelCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Results Content */}
                  {!isResultsPanelCollapsed && (
                    <div className="p-4 max-h-80 overflow-y-auto">
                      {/* Output */}
                      {executionResult.stdout && (
                        <div className="mb-3">
                          <h4 className="text-xs font-medium text-green-400 mb-1">Output:</h4>
                          <pre className="bg-zinc-900 p-3 rounded text-sm text-white font-mono whitespace-pre-wrap overflow-x-auto border border-zinc-700">
                            {executionResult.stdout}
                          </pre>
                        </div>
                      )}

                      {/* Compilation Output */}
                      {executionResult.compile_output && (
                        <div className="mb-3">
                          <h4 className="text-xs font-medium text-yellow-400 mb-1">Compilation:</h4>
                          <pre className="bg-zinc-900 p-3 rounded text-sm text-yellow-200 font-mono whitespace-pre-wrap overflow-x-auto border border-zinc-700">
                            {executionResult.compile_output}
                          </pre>
                        </div>
                      )}

                      {/* Error Output */}
                      {executionResult.stderr && (
                        <div className="mb-3">
                          <h4 className="text-xs font-medium text-red-400 mb-1">Error:</h4>
                          <pre className="bg-zinc-900 p-3 rounded text-sm text-red-200 font-mono whitespace-pre-wrap overflow-x-auto border border-zinc-700">
                            {executionResult.stderr}
                          </pre>
                        </div>
                      )}

                      {/* Expected Output */}
                      {question.expected_output && (
                        <div>
                          <h4 className="text-xs font-medium text-blue-400 mb-1">Expected Output:</h4>
                          <pre className="bg-zinc-900 p-3 rounded text-sm text-blue-200 font-mono whitespace-pre-wrap overflow-x-auto border border-zinc-700">
                            {question.expected_output}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  )
} 
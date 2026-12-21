'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { X, FileText, Volume2, Globe, Play, Clock, Target, CheckCircle, ExternalLink, Download } from 'lucide-react'
import { tw, utils } from '@/config/design-system'
import { useState } from 'react'

interface NodeDetailSidebarProps {
  node: any
  onClose: () => void
}

export function NodeDetailSidebar({ node, onClose }: NodeDetailSidebarProps) {
  const [isLoadingResource, setIsLoadingResource] = useState(false)
  const [resourceError, setResourceError] = useState('')

  const handleViewResource = async (nodeId: string) => {
    try {
      setIsLoadingResource(true)
      setResourceError('')

      const response = await fetch(`/api/learning-paths/nodes/${nodeId}/resource`)
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to fetch resource')
      }

      const data = await response.json()
      
      if (data.status === 'success' && data.data) {
        const { node: nodeData, resource } = data.data
        
        // Handle different resource types
        if (nodeData.node_type === 'document' && resource.document_content) {
          // Create optimized document viewer with instant loading
          const newWindow = window.open('', '_blank')
          if (newWindow) {
            // Pre-process content for faster rendering
            const processedContent = resource.document_content
              .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre class="code-block" data-lang="$1"><code>$2</code></pre>')
              .replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')
              .replace(/^# (.*$)/gm, '<h1>$1</h1>')
              .replace(/^## (.*$)/gm, '<h2>$1</h2>')
              .replace(/^### (.*$)/gm, '<h3>$1</h3>')
              .replace(/^#### (.*$)/gm, '<h4>$1</h4>')
              .replace(/^\* (.*$)/gm, '<li>$1</li>')
              .replace(/^\d+\. (.*$)/gm, '<li>$1</li>')
              .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
              .replace(/\*(.*?)\*/g, '<em>$1</em>')
              .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>')
              .replace(/\n\n/g, '</p><p>')
              .replace(/\n/g, '<br>')

            const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${resource.document_title || 'Learning Resource'}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      line-height: 1.6; color: #e5e7eb;
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
      min-height: 100vh; padding: 0;
    }
    .container { max-width: 900px; margin: 0 auto; padding: 2rem; }
    .header { border-bottom: 2px solid #374151; padding-bottom: 1.5rem; margin-bottom: 2rem; }
    .title {
      font-size: 2.5rem; font-weight: 700; color: #f9fafb; margin-bottom: 0.5rem;
      background: linear-gradient(135deg, #60a5fa, #34d399);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .subtitle { color: #9ca3af; font-size: 1.1rem; }
    .content { font-size: 1rem; line-height: 1.8; }
    .content h1, .content h2, .content h3, .content h4 {
      color: #f9fafb; margin: 2rem 0 1rem 0; font-weight: 600;
    }
    .content h1 { font-size: 2rem; border-bottom: 2px solid #374151; padding-bottom: 0.5rem; }
    .content h2 { font-size: 1.75rem; }
    .content h3 { font-size: 1.5rem; }
    .content h4 { font-size: 1.25rem; }
    .content p { margin: 1rem 0; color: #d1d5db; }
    .content ul, .content ol { margin: 1rem 0; padding-left: 2rem; color: #d1d5db; }
    .content li { margin: 0.5rem 0; list-style-type: disc; }
    .inline-code {
      background: #374151; color: #fbbf24; padding: 0.2rem 0.4rem;
      border-radius: 4px; font-family: Monaco, monospace; font-size: 0.9rem;
    }
    .code-block {
      background: #1f2937; border: 1px solid #374151; border-radius: 8px;
      padding: 1.5rem; margin: 1.5rem 0; overflow-x: auto; color: #e5e7eb;
    }
    .code-block code { background: none; color: inherit; padding: 0; }
    .content a {
      color: #60a5fa; text-decoration: none; border-bottom: 1px solid transparent;
      transition: border-color 0.2s ease;
    }
    .content a:hover { border-bottom-color: #60a5fa; }
    .content strong { color: #f9fafb; font-weight: 600; }
    .content em { color: #fbbf24; font-style: italic; }
    .footer {
      margin-top: 3rem; padding-top: 2rem; border-top: 1px solid #374151;
      text-align: center; color: #6b7280; font-size: 0.9rem;
    }
    ::-webkit-scrollbar { width: 8px; }
    ::-webkit-scrollbar-track { background: #1f2937; }
    ::-webkit-scrollbar-thumb { background: #374151; border-radius: 4px; }
    ::-webkit-scrollbar-thumb:hover { background: #4b5563; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1 class="title">${resource.document_title || 'Learning Resource'}</h1>
      <p class="subtitle">Learning Document • ${nodeData.scope}</p>
    </div>
    <div class="content">
      <p>${processedContent}</p>
    </div>
    <div class="footer">
      <p>Generated by Adivirtus AI Learning Platform</p>
    </div>
  </div>
</body>
</html>`

            newWindow.document.write(html)
            newWindow.document.close()
          }
        } else if (nodeData.node_type === 'article' && resource.article_url) {
          // Open article URL in new tab
          window.open(resource.article_url, '_blank')
        } else if (nodeData.node_type === 'video' && resource.video_url) {
          // Open video URL in new tab
          window.open(resource.video_url, '_blank')
        } else if (nodeData.node_type === 'audio' && resource.audio_url) {
          // Open audio URL in new tab
          window.open(resource.audio_url, '_blank')
        } else {
          throw new Error('Resource content not available')
        }
      } else {
        throw new Error('Resource not found')
      }
    } catch (error) {
      console.error('Error viewing resource:', error)
      setResourceError(error instanceof Error ? error.message : 'Failed to load resource')
    } finally {
      setIsLoadingResource(false)
    }
  }
  const getNodeTypeConfig = (nodeType: string) => {
    switch (nodeType) {
      case 'document':
        return {
          icon: <FileText className="w-5 h-5" />,
          color: 'text-blue-400',
          bgColor: 'bg-blue-500/10',
          borderColor: 'border-blue-500/20',
          label: 'Document'
        }
      case 'audio':
        return {
          icon: <Volume2 className="w-5 h-5" />,
          color: 'text-green-400',
          bgColor: 'bg-green-500/10',
          borderColor: 'border-green-500/20',
          label: 'Audio'
        }
      case 'article':
        return {
          icon: <Globe className="w-5 h-5" />,
          color: 'text-purple-400',
          bgColor: 'bg-purple-500/10',
          borderColor: 'border-purple-500/20',
          label: 'Article'
        }
      case 'video':
        return {
          icon: <Play className="w-5 h-5" />,
          color: 'text-red-400',
          bgColor: 'bg-red-500/10',
          borderColor: 'border-red-500/20',
          label: 'Video'
        }
      default:
        return {
          icon: <FileText className="w-5 h-5" />,
          color: 'text-gray-400',
          bgColor: 'bg-gray-500/10',
          borderColor: 'border-gray-500/20',
          label: 'Resource'
        }
    }
  }

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'ready':
        return {
          color: 'text-emerald-400',
          bgColor: 'bg-emerald-500/10',
          label: 'Ready',
          icon: <CheckCircle className="w-4 h-4" />
        }
      case 'generating':
        return {
          color: 'text-blue-400',
          bgColor: 'bg-blue-500/10',
          label: 'Generating',
          icon: <div className="w-4 h-4 border border-blue-400 border-t-transparent rounded-full animate-spin" />
        }
      case 'failed':
        return {
          color: 'text-red-400',
          bgColor: 'bg-red-500/10',
          label: 'Failed',
          icon: <X className="w-4 h-4" />
        }
      default:
        return {
          color: 'text-gray-400',
          bgColor: 'bg-gray-500/10',
          label: 'Pending',
          icon: <Clock className="w-4 h-4" />
        }
    }
  }

  const typeConfig = getNodeTypeConfig(node.node_type)
  const statusConfig = getStatusConfig(node.status)

  return (
    <AnimatePresence>
      {/* Mobile overlay backdrop */}
      <motion.div
        key="sidebar-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/50 z-40 sm:hidden"
      />
      
      <motion.div
        key="sidebar-content"
        initial={{ x: '100%', opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: '100%', opacity: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className={utils.cn(
          'w-full sm:w-80 md:w-96 lg:w-80 xl:w-96 h-full backdrop-blur-sm',
          'fixed sm:relative top-0 right-0 z-50 sm:z-auto'
        )}
        style={{ 
          background: 'linear-gradient(to bottom, rgba(8, 8, 10, 0.98), rgba(12, 12, 15, 0.98))'
        }}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-800/50">
            <div className="flex items-center gap-3">
              <div className={utils.cn(
                'p-2 rounded-lg',
                typeConfig.bgColor
              )}>
                <div className={typeConfig.color}>
                  {typeConfig.icon}
                </div>
              </div>
              <div>
                <h3 className={utils.cn('font-semibold', tw.text.primary)}>
                  {typeConfig.label}
                </h3>
                <p className={utils.cn('text-sm', tw.text.secondary)}>
                  Step {node.node_number}
                </p>
              </div>
            </div>
            
            <button
              onClick={onClose}
              className={utils.cn(
                'p-2 rounded-lg transition-colors',
                tw.hover.subtle
              )}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            {/* Status */}
            <div>
              <h4 className={utils.cn('text-sm font-semibold mb-2', tw.text.primary)}>
                Status
              </h4>
              <div className={utils.cn(
                'flex items-center gap-2 p-3 rounded-lg',
                statusConfig.bgColor
              )}>
                <div className={statusConfig.color}>
                  {statusConfig.icon}
                </div>
                <span className={utils.cn('text-sm font-medium', statusConfig.color)}>
                  {statusConfig.label}
                </span>
              </div>
            </div>

            {/* Overview */}
            <div>
              <h4 className={utils.cn('text-sm font-semibold mb-3', tw.text.primary)}>
                Overview
              </h4>
              <div className="space-y-3">
                <div>
                  <h5 className={utils.cn('text-sm font-medium mb-1', tw.text.primary)}>
                    {node.scope}
                  </h5>
                  <p className={utils.cn('text-sm leading-relaxed', tw.text.secondary)}>
                    {node.description}
                  </p>
                </div>
              </div>
            </div>

            {/* Metrics */}
            <div>
              <h4 className={utils.cn('text-sm font-semibold mb-3', tw.text.primary)}>
                Learning Metrics
              </h4>
              <div className="grid grid-cols-1 gap-3">
                <div className={utils.cn(
                  'p-3 rounded-lg',
                  'bg-gray-800/30'
                )}>
                  <div className="flex items-center gap-2 mb-2">
                    <Target className="w-4 h-4 text-orange-400" />
                    <span className={utils.cn('text-sm font-medium', tw.text.primary)}>
                      Gap Reduction
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={utils.cn(
                      'text-lg font-semibold text-orange-400',
                      tw.typography.monoNumbers
                    )}>
                      {Math.round(node.gap_reduction_percentage)}%
                    </span>
                    <div className="w-16 bg-gray-700 rounded-full h-2">
                      <div 
                        className="h-2 rounded-full bg-orange-400"
                        style={{ width: `${Math.min(node.gap_reduction_percentage, 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className={utils.cn(
                  'p-3 rounded-lg',
                  'bg-gray-800/30'
                )}>
                  <div className="flex items-center gap-2 mb-2">
                    <Clock className="w-4 h-4 text-purple-400" />
                    <span className={utils.cn('text-sm font-medium', tw.text.primary)}>
                      Estimated Duration
                    </span>
                  </div>
                  <span className={utils.cn(
                    'text-lg font-semibold text-purple-400',
                    tw.typography.monoNumbers
                  )}>
                    {node.estimated_duration_minutes || 20} minutes
                  </span>
                </div>
              </div>
            </div>

            {/* Learning Objectives */}
            {node.learning_objectives && node.learning_objectives.length > 0 && (
              <div>
                <h4 className={utils.cn('text-sm font-semibold mb-3', tw.text.primary)}>
                  Learning Objectives
                </h4>
                <ul className="space-y-2">
                  {node.learning_objectives.map((objective: string, index: number) => (
                    <li key={index} className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-2 flex-shrink-0" />
                      <span className={utils.cn('text-sm', tw.text.secondary)}>
                        {objective}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Key Concepts */}
            {node.key_concepts && node.key_concepts.length > 0 && (
              <div>
                <h4 className={utils.cn('text-sm font-semibold mb-3', tw.text.primary)}>
                  Key Concepts
                </h4>
                <div className="flex flex-wrap gap-2">
                  {node.key_concepts.map((concept: string, index: number) => (
                    <span
                      key={index}
                      className={utils.cn(
                        'px-2 py-1 rounded-full text-xs',
                        'bg-gray-800/50 text-gray-300'
                      )}
                    >
                      {concept}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            {node.status === 'ready' && (
              <div>
                <h4 className={utils.cn('text-sm font-semibold mb-3', tw.text.primary)}>
                  Actions
                </h4>
                <div className="space-y-2">
                  <button 
                    onClick={() => handleViewResource(node.id)}
                    disabled={isLoadingResource}
                    className={utils.cn(
                      'w-full flex items-center gap-2 p-3 rounded-lg transition-colors',
                      'bg-blue-500/10 hover:bg-blue-500/20 text-blue-400',
                      'disabled:opacity-50 disabled:cursor-not-allowed'
                    )}
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span className="text-sm font-medium">
                      {isLoadingResource ? 'Loading...' : 'View Resource'}
                    </span>
                  </button>
                  
                  {resourceError && (
                    <div className="text-red-400 text-xs mt-1 p-2 bg-red-500/10 rounded">
                      {resourceError}
                    </div>
                  )}
                  
                  {node.node_type === 'document' && (
                    <button className={utils.cn(
                      'w-full flex items-center gap-2 p-3 rounded-lg transition-colors',
                      'bg-green-500/10 hover:bg-green-500/20 text-green-400'
                    )}>
                      <Download className="w-4 h-4" />
                      <span className="text-sm font-medium">Download PDF</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  )
} 
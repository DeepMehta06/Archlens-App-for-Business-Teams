'use client'

import { memo } from 'react'
import { Handle, Position, NodeProps } from 'reactflow'
import { motion } from 'framer-motion'
import { FileText, Clock, Target, CheckCircle } from 'lucide-react'
import { tw, utils } from '@/config/design-system'

interface DocumentNodeData {
  id: string
  node_number: number
  scope: string
  description: string
  gap_reduction_percentage: number
  estimated_duration_minutes?: number
  status: 'pending' | 'generating' | 'ready' | 'failed'
  isSelected: boolean
  onSelect: () => void
}

export const DocumentNode = memo(({ data }: NodeProps<DocumentNodeData>) => {
  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'ready':
        return {
          color: 'text-emerald-400',
          bgColor: 'bg-emerald-500/10',
          borderColor: 'border-emerald-500/30',
          icon: <CheckCircle className="w-3 h-3" />
        }
      case 'generating':
        return {
          color: 'text-blue-400',
          bgColor: 'bg-blue-500/10',
          borderColor: 'border-blue-500/30',
          icon: <div className="w-3 h-3 border border-blue-400 border-t-transparent rounded-full animate-spin" />
        }
      case 'failed':
        return {
          color: 'text-red-400',
          bgColor: 'bg-red-500/10',
          borderColor: 'border-red-500/30',
          icon: <Target className="w-3 h-3" />
        }
      default:
        return {
          color: 'text-gray-400',
          bgColor: 'bg-gray-500/10',
          borderColor: 'border-gray-500/30',
          icon: <Clock className="w-3 h-3" />
        }
    }
  }

  const statusConfig = getStatusConfig(data.status)

  return (
    <>
      <Handle 
        type="target" 
        position={Position.Top} 
        style={{ background: '#3B82F6', border: 'none', width: 8, height: 8 }}
      />
      
      <motion.div
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={data.onSelect}
        className={utils.cn(
          'w-80 p-4 rounded-xl backdrop-blur-sm transition-all duration-200 cursor-pointer',
          data.isSelected 
            ? 'ring-2 ring-blue-500 shadow-lg shadow-blue-500/20' 
            : 'hover:ring-1 hover:ring-gray-600',
          tw.bg.card
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className={utils.cn(
              'p-1.5 rounded-lg',
              'bg-blue-500/10'
            )}>
              <FileText className="w-4 h-4 text-blue-400" />
            </div>
            <div className="flex items-center gap-2">
              <span className={utils.cn(
                'text-xs px-2 py-1 rounded-full font-medium',
                'bg-blue-500/10 text-blue-400'
              )}>
                Document
              </span>
              <span className={utils.cn(
                'text-xs px-2 py-1 rounded-full font-medium',
                statusConfig.bgColor,
                statusConfig.color
              )}>
                Step {data.node_number}
              </span>
            </div>
          </div>
          
          <div className={utils.cn(
            'flex items-center gap-1',
            statusConfig.color
          )}>
            {statusConfig.icon}
          </div>
        </div>

        {/* Content */}
        <div className="space-y-3">
          <div>
            <h3 className={utils.cn(
              'font-semibold text-sm mb-1',
              tw.text.primary
            )}>
              {data.scope}
            </h3>
            <p className={utils.cn(
              'text-xs leading-relaxed',
              tw.text.secondary
            )}>
              {data.description}
            </p>
          </div>

          {/* Metrics */}
          <div className="grid grid-cols-2 gap-3">
            <div className={utils.cn(
              'p-2 rounded-lg',
              'bg-gray-800/30'
            )}>
              <div className="flex items-center gap-1 mb-1">
                <Target className="w-3 h-3 text-orange-400" />
                <span className={utils.cn('text-xs', tw.text.tertiary)}>
                  Gap Reduction
                </span>
              </div>
              <span className={utils.cn(
                'text-sm font-semibold text-orange-400',
                tw.typography.monoNumbers
              )}>
                {Math.round(data.gap_reduction_percentage)}%
              </span>
            </div>
            
            <div className={utils.cn(
              'p-2 rounded-lg',
              'bg-gray-800/30'
            )}>
              <div className="flex items-center gap-1 mb-1">
                <Clock className="w-3 h-3 text-purple-400" />
                <span className={utils.cn('text-xs', tw.text.tertiary)}>
                  Duration
                </span>
              </div>
              <span className={utils.cn(
                'text-sm font-semibold text-purple-400',
                tw.typography.monoNumbers
              )}>
                {data.estimated_duration_minutes || 20}min
              </span>
            </div>
          </div>
        </div>
      </motion.div>
      
      <Handle 
        type="source" 
        position={Position.Bottom} 
        style={{ background: '#3B82F6', border: 'none', width: 8, height: 8 }}
      />
    </>
  )
}) 
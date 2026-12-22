'use client'

import { useCallback, useEffect, useMemo } from 'react'
import { motion } from 'framer-motion'
import ReactFlow, {
  Node,
  Edge,
  useNodesState,
  useEdgesState,
  Controls,
  Background,
  ConnectionMode,
  NodeTypes,
  MarkerType,
} from 'reactflow'
import 'reactflow/dist/style.css'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { tw, utils } from '@/config/design-system'
import { DocumentNode } from './nodes/DocumentNode'
import { AudioNode } from './nodes/AudioNode'
import { ArticleNode } from './nodes/ArticleNode'
import { VideoNode } from './nodes/VideoNode'

interface PathData {
  id: string
  skill_name: string
  nodes: any[]
}

interface LearningPathFlowProps {
  pathData: PathData | null
  loading: boolean
  error: string | null
  onNodeSelect: (node: any) => void
  selectedNode: any
}

const nodeTypes: NodeTypes = {
  document: DocumentNode,
  audio: AudioNode,
  article: ArticleNode,
  video: VideoNode,
}

export function LearningPathFlow({ 
  pathData, 
  loading, 
  error, 
  onNodeSelect, 
  selectedNode 
}: LearningPathFlowProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])

  // Transform path data to React Flow format
  const { flowNodes, flowEdges } = useMemo(() => {
    if (!pathData?.nodes) {
      return { flowNodes: [], flowEdges: [] }
    }

    const sortedNodes = [...pathData.nodes].sort((a, b) => a.node_number - b.node_number)
    
    const flowNodes: Node[] = sortedNodes.map((node, index) => ({
      id: node.id,
      type: node.node_type,
      position: { 
        x: 50, // Center horizontally with some padding
        y: index * 280 + 60 // Increased vertical spacing between nodes
      },
      data: {
        ...node,
        isSelected: selectedNode?.id === node.id,
        onSelect: () => onNodeSelect(node)
      },
      draggable: false,
    }))

    const flowEdges: Edge[] = []
    for (let i = 0; i < flowNodes.length - 1; i++) {
      flowEdges.push({
        id: `edge-${i}`,
        source: flowNodes[i].id,
        target: flowNodes[i + 1].id,
        type: 'smoothstep',
        style: {
          stroke: '#6B7280',
          strokeWidth: 2,
          strokeDasharray: '5,5',
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#6B7280',
          width: 20,
          height: 20,
        },
      })
    }

    return { flowNodes, flowEdges }
  }, [pathData, selectedNode, onNodeSelect])

  useEffect(() => {
    setNodes(flowNodes)
    setEdges(flowEdges)
  }, [flowNodes, flowEdges, setNodes, setEdges])

  const onNodeClick = useCallback((event: React.MouseEvent, node: Node) => {
    event.stopPropagation()
    onNodeSelect(node.data)
  }, [onNodeSelect])

  if (loading) {
    return (
      <div className={utils.cn(
        'h-[600px] rounded-xl border flex items-center justify-center',
        tw.bg.card,
        tw.border.primary
      )}>
        <div className="text-center space-y-4">
          <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto"></div>
          <div>
            <h3 className={utils.cn('text-lg font-semibold mb-2', tw.text.primary)}>
              Loading Learning Path
            </h3>
            <p className={utils.cn('text-sm', tw.text.secondary)}>
              Preparing your learning resources...
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={utils.cn(
        'h-[600px] rounded-xl border flex items-center justify-center',
        tw.bg.card,
        tw.border.primary
      )}>
        <div className="text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
          <div>
            <h3 className={utils.cn('text-lg font-semibold mb-2', tw.text.primary)}>
              Unable to Load Learning Path
            </h3>
            <p className={utils.cn('text-sm', tw.text.secondary)}>
              {error}
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (!pathData || !pathData.nodes || pathData.nodes.length === 0) {
    return (
      <div className={utils.cn(
        'h-[600px] rounded-xl border flex items-center justify-center',
        tw.bg.card,
        tw.border.primary
      )}>
        <div className="text-center space-y-4">
          <RefreshCw className="w-12 h-12 text-gray-400 mx-auto" />
          <div>
            <h3 className={utils.cn('text-lg font-semibold mb-2', tw.text.primary)}>
              No Learning Resources
            </h3>
            <p className={utils.cn('text-sm', tw.text.secondary)}>
              This learning path doesn't have any resources yet.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={utils.cn(
        'h-[800px] w-full rounded-xl overflow-hidden'
      )}
      style={{ 
        background: 'linear-gradient(to bottom, rgba(8, 8, 10, 1), rgba(12, 12, 15, 1))'
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        nodeTypes={nodeTypes}
        connectionMode={ConnectionMode.Strict}
        fitView
        fitViewOptions={{
          padding: 0.3,
          includeHiddenNodes: false,
        }}
        minZoom={0.3}
        maxZoom={1.2}
        defaultViewport={{ x: 0, y: 0, zoom: 0.8 }}
        proOptions={{ hideAttribution: true }}
      >
        <Background 
          color="#374151" 
          gap={20} 
          size={1}
          style={{ opacity: 0.3 }}
        />
        
        {/* Custom Controls - Hidden for clean interface */}
        <Controls 
          style={{ display: 'none' }} 
          showZoom={false}
          showFitView={false}
          showInteractive={false}
        />
      </ReactFlow>
    </motion.div>
  )
} 
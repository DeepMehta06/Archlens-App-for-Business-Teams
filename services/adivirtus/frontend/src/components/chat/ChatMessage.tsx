'use client';

import { ChatMessage as ChatMessageType } from '@/types/chat';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/cjs/styles/prism';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { tw, utils } from '@/config/design-system';
import { Copy, RotateCcw, Check, Paperclip, Loader2, AlertCircle, Code, Table as TableIcon } from 'lucide-react';
import { useState } from 'react';

interface ChatMessageProps {
  message: ChatMessageType;
  isStreaming?: boolean;
  onRegenerate?: () => void;
}

// Custom code block component with syntax highlighting
const CodeBlock = ({ 
  node, 
  inline, 
  className, 
  children, 
  ...props 
}: any) => {
  const [copied, setCopied] = useState(false);
  
  // Extract language from className (e.g., "language-python" -> "python")
  const match = /language-(\w+)/.exec(className || '');
  const language = match ? match[1] : '';
  
  const codeContent = String(children).replace(/\n$/, '');

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(codeContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy code: ', err);
    }
  };

  if (inline) {
    // Inline code
    return (
      <code 
        className="px-1.5 py-0.5 rounded-md text-sm font-mono bg-gray-800/50 text-blue-300 border border-gray-700/30" 
        {...props}
      >
        {children}
      </code>
    );
  }

  // Block code with syntax highlighting
  return (
    <div className="relative group my-4">
      {/* Header with language and copy button */}
      <div className="flex items-center justify-between px-4 py-2 rounded-t-lg" style={{ backgroundColor: '#171717' }}>
        <div className="flex items-center gap-2">
          <Code className="w-4 h-4 text-gray-400" />
          <span className="text-sm text-gray-300 font-medium">
            {language ? language.toUpperCase() : 'CODE'}
          </span>
        </div>
        <button
          onClick={handleCopyCode}
          className="flex items-center gap-1 px-2 py-1 rounded-md text-xs text-gray-400 hover:text-gray-300 hover:bg-gray-800/50 transition-all duration-200 opacity-0 group-hover:opacity-100"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3" />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      
      {/* Code content with syntax highlighting */}
      <div className="rounded-b-lg overflow-hidden">
        <SyntaxHighlighter
          style={oneDark}
          language={language || 'text'}
          customStyle={{
            margin: 0,
            padding: '16px',
            background: '#0F0F0F',
            fontSize: '14px',
            lineHeight: '1.5',
            borderRadius: '0',
            border: 'none',
          }}
          showLineNumbers={language && codeContent.split('\n').length > 1}
          lineNumberStyle={{
            color: '#6B7280',
            paddingRight: '16px',
            marginRight: '16px',
            borderRight: '1px solid #374151',
          }}
          lineProps={{
            style: { 
              display: 'block',
              background: 'transparent !important',
              backgroundColor: 'transparent !important',
            }
          }}
          wrapLines={true}
          {...props}
        >
          {codeContent}
        </SyntaxHighlighter>
      </div>
    </div>
  );
};

// Custom table component with better styling
const Table = ({ children, ...props }: any) => (
  <div className="my-4 overflow-x-auto">
    <div className="inline-block min-w-full align-middle">
      <div className="overflow-hidden border border-gray-700/30 rounded-lg">
        <table 
          className="min-w-full divide-y divide-gray-700/30"
          style={{ backgroundColor: '#0F0F0F' }}
          {...props}
        >
          {children}
        </table>
      </div>
    </div>
  </div>
);

const TableHead = ({ children, ...props }: any) => (
  <thead style={{ backgroundColor: '#171717' }} {...props}>
    {children}
  </thead>
);

const TableBody = ({ children, ...props }: any) => (
  <tbody className="divide-y divide-gray-700/30" style={{ backgroundColor: '#0F0F0F' }} {...props}>
    {children}
  </tbody>
);

const TableRow = ({ children, ...props }: any) => (
  <tr className="hover:bg-gray-800/30 transition-colors duration-150" {...props}>
    {children}
  </tr>
);

const TableCell = ({ children, ...props }: any) => (
  <td 
    className="px-4 py-3 text-sm text-gray-300 whitespace-nowrap border-r border-gray-700/30 last:border-r-0" 
    {...props}
  >
    {children}
  </td>
);

const TableHeaderCell = ({ children, ...props }: any) => (
  <th 
    className="px-4 py-3 text-left text-sm font-semibold text-gray-200 whitespace-nowrap border-r border-gray-700/30 last:border-r-0" 
    style={{ backgroundColor: '#171717' }}
    {...props}
  >
    {children}
  </th>
);

// Custom blockquote component
const Blockquote = ({ children, ...props }: any) => (
  <blockquote 
    className="border-l-4 border-blue-500/50 pl-4 py-2 my-4 bg-blue-500/5 text-gray-300 italic"
    {...props}
  >
    {children}
  </blockquote>
);

// Custom list components
const OrderedList = ({ children, ...props }: any) => (
  <ol className="list-decimal list-inside space-y-1 my-3 text-gray-300" {...props}>
    {children}
  </ol>
);

const UnorderedList = ({ children, ...props }: any) => (
  <ul className="list-disc list-inside space-y-1 my-3 text-gray-300" {...props}>
    {children}
  </ul>
);

const ListItem = ({ children, ...props }: any) => (
  <li className="text-gray-300 leading-relaxed" {...props}>
    {children}
  </li>
);

// Custom heading components
const Heading1 = ({ children, ...props }: any) => (
  <h1 className="text-2xl font-bold text-white mt-6 mb-4 pb-2 border-b border-gray-700/30" {...props}>
    {children}
  </h1>
);

const Heading2 = ({ children, ...props }: any) => (
  <h2 className="text-xl font-semibold text-white mt-5 mb-3" {...props}>
    {children}
  </h2>
);

const Heading3 = ({ children, ...props }: any) => (
  <h3 className="text-lg font-medium text-white mt-4 mb-2" {...props}>
    {children}
  </h3>
);

// Custom paragraph component
const Paragraph = ({ children, ...props }: any) => (
  <p className="text-gray-300 leading-relaxed my-3" {...props}>
    {children}
  </p>
);

// Custom link component
const Link = ({ children, href, ...props }: any) => (
  <a 
    href={href}
    className="text-blue-400 hover:text-blue-300 underline underline-offset-2 hover:underline-offset-4 transition-all duration-200"
    target="_blank"
    rel="noopener noreferrer"
    {...props}
  >
    {children}
  </a>
);

// Custom horizontal rule
const HorizontalRule = ({ ...props }: any) => (
  <hr className="my-6 border-0 h-px bg-gradient-to-r from-transparent via-gray-600 to-transparent" {...props} />
);

// Markdown components mapping
const markdownComponents = {
  code: CodeBlock,
  table: Table,
  thead: TableHead,
  tbody: TableBody,
  tr: TableRow,
  td: TableCell,
  th: TableHeaderCell,
  blockquote: Blockquote,
  ol: OrderedList,
  ul: UnorderedList,
  li: ListItem,
  h1: Heading1,
  h2: Heading2,
  h3: Heading3,
  p: Paragraph,
  a: Link,
  hr: HorizontalRule,
};

export default function ChatMessage({ message, isStreaming = false, onRegenerate }: ChatMessageProps) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);
  
  // Check if this is a file upload message
  const isFileUpload = message.metadata?.type === 'file_upload';
  const isUploading = message.metadata?.isUploading;
  const uploadSuccess = message.metadata?.uploadSuccess;
  const uploadError = message.metadata?.error;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  const handleRegenerate = () => {
    if (onRegenerate && !isStreaming) {
      onRegenerate();
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Check if message contains code or tables for enhanced rendering indication
  const hasCodeBlocks = message.content.includes('```');
  const hasTables = message.content.includes('|') && message.content.includes('---');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`flex p-4 sm:p-6 ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      <div className="max-w-[85%] sm:max-w-[80%] group">
        {isUser ? (
          isFileUpload ? (
            // File upload message with blue tint
            <div
              className="rounded-2xl px-4 py-3 sm:px-6 sm:py-4 shadow-lg"
              style={{ 
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                color: '#ffffff',
                border: '1px solid rgba(59, 130, 246, 0.3)',
                backdropFilter: 'none'
              }}
            >
              <div className="flex items-center gap-3">
                {isUploading ? (
                  <Loader2 className="w-5 h-5 text-blue-400 animate-spin flex-shrink-0" />
                ) : uploadSuccess ? (
                  <Paperclip className="w-5 h-5 text-blue-400 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <p 
                    className="leading-relaxed truncate"
                    style={{ 
                      fontFamily: 'Geist, system-ui, sans-serif',
                      fontWeight: 400,
                      fontSize: '16px',
                      lineHeight: '24px',
                      color: '#ffffff',
                      margin: 0
                    }}
                  >
                    {message.content}
                  </p>
                  {message.metadata?.fileSize && (
                    <p 
                      className="text-sm opacity-70 mt-1"
                      style={{ 
                        fontFamily: 'Geist, system-ui, sans-serif',
                        color: '#ffffff',
                        margin: 0
                      }}
                    >
                      {formatFileSize(message.metadata.fileSize)}
                    </p>
                  )}
                  {uploadError && (
                    <p 
                      className="text-sm text-red-400 mt-1"
                      style={{ 
                        fontFamily: 'Geist, system-ui, sans-serif',
                        margin: 0
                      }}
                    >
                      {uploadError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            // Regular text message
            <div
              className="rounded-2xl px-4 py-3 sm:px-6 sm:py-4 shadow-lg"
              style={{ 
                backgroundColor: '#ffffff',
                color: '#000000',
                border: '1px solid #e5e7eb',
                backdropFilter: 'none'
              }}
            >
              <p 
                className="leading-relaxed"
                style={{ 
                  fontFamily: 'Geist, system-ui, sans-serif',
                  fontWeight: 400,
                  fontSize: '16px',
                  lineHeight: '24px',
                  color: '#000000',
                  margin: 0
                }}
              >
                {message.content}
              </p>
            </div>
          )
        ) : (
          <div>
            {/* Enhanced content indicators */}
            {(hasCodeBlocks || hasTables) && (
              <div className="flex items-center gap-2 mb-3 text-xs text-gray-400">
                {hasCodeBlocks && (
                  <div className="flex items-center gap-1">
                    <Code className="w-3 h-3" />
                    <span>Code</span>
                  </div>
                )}
                {hasTables && (
                  <div className="flex items-center gap-1">
                    <TableIcon className="w-3 h-3" />
                    <span>Tables</span>
                  </div>
                )}
              </div>
            )}
            
            <div 
              className="prose prose-sm prose-invert max-w-none text-white markdown-content"
              style={{ 
                fontFamily: 'Geist, system-ui, sans-serif',
                fontWeight: 400,
                fontSize: '16px',
                lineHeight: '24px'
              }}
            >
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeRaw]}
                components={markdownComponents}
              >
                {message.content}
              </ReactMarkdown>
            </div>
            
            {/* Action buttons for AI messages */}
            {!isStreaming && (
              <div className="flex items-center gap-2 mt-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-xs text-gray-400 hover:text-gray-300 hover:bg-gray-800/50 transition-all duration-200"
                  title="Copy to clipboard"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                
                {onRegenerate && (
                  <button
                    onClick={handleRegenerate}
                    className="flex items-center gap-1 px-2 py-1 rounded-md text-xs text-gray-400 hover:text-gray-300 hover:bg-gray-800/50 transition-all duration-200"
                    title="Regenerate response"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Regenerate</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
} 
'use client'

import { motion } from 'framer-motion'
import { colors, fonts, tw, components, animations, utils } from '@/config/design-system'

interface MCQQuestionProps {
  question: {
    id: string
    prompt: string
    type: string
    options?: Array<{ text: string; value: any }>
  }
  answer?: any
  onAnswer: (id: string, value: any) => void
}

export default function MCQQuestion({ question, answer, onAnswer }: MCQQuestionProps) {
  if (!question.options) return null;

  const isOptionSelected = (optionValue: any): boolean => {
    if (answer === undefined) return false;
    
    if (typeof optionValue !== 'object' || optionValue === null) {
      return answer === optionValue;
    }
    
    if (typeof answer === 'object' && answer !== null) {
      return JSON.stringify(optionValue) === JSON.stringify(answer);
    }
    
    return false;
  };

  return (
    <div className="space-y-6 sm:space-y-8 w-full">
      {/* Question Header */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="w-full"
      >
        <h3
          className="text-xl sm:text-2xl lg:text-3xl font-medium leading-relaxed mb-8"
          style={{ fontFamily: 'Segoe UI, Arial, sans-serif', fontWeight: 400 }}
        >
          {question.prompt}
        </h3>
      </motion.div>

      {/* Options Grid */}
      <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
        {question.options.map((option, index) => {
          const selected = isOptionSelected(option.value);
          const optionLabels = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
          return (
            <motion.label
              initial={{ opacity: 0, y: 10 }}
              animate={{ 
                opacity: 1, 
                y: 0,
                transition: { delay: index * 0.05, duration: 0.2 }
              }}
              key={`${question.id}-${index}`}
              tabIndex={0}
              className={utils.cn(
                "group relative flex items-center min-h-[96px] px-6 sm:px-8 py-6 rounded-[12px] cursor-pointer transition-all duration-200 w-full",
                selected
                  ? "border-2 border-blue-500 shadow-[0_0_12px_2px_rgba(59,130,246,0.15)] bg-[#181A20]"
                  : "border-2 border-transparent bg-[#181A20] hover:border-blue-700 hover:shadow-[0_0_8px_1px_rgba(59,130,246,0.10)]",
                "focus:outline-none focus:ring-2 focus:ring-blue-500"
              )}
              style={{
                fontFamily: 'Segoe UI, Arial, sans-serif',
                transition: 'box-shadow 0.2s, border-color 0.2s, background 0.2s',
              }}
              onKeyDown={e => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  onAnswer(question.id, option.value);
                }
              }}
            >
             

              {/* Hidden Input */}
              <input
                type="radio"
                name={question.id}
                checked={selected}
                onChange={() => onAnswer(question.id, option.value)}
                className="sr-only"
                tabIndex={-1}
              />

              {/* Option Text */}
              <span
                className={utils.cn(
                  "flex-1 align-center text-base sm:text-lg leading-relaxed transition-colors duration-200 text-left",
                  selected ? "text-white font-medium" : "text-gray-300 group-hover:text-white"
                )}
                style={{ fontFamily: 'Segoe UI, Arial, sans-serif', fontWeight: 400 }}
              >
                {option.text}
              </span>
            </motion.label>
          );
        })}
      </div>
    </div>
  )
} 
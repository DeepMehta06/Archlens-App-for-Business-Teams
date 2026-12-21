'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import EnhancedCodingEnvironment from '@/components/assessment/questions/EnhancedCodingEnvironment'
import { ArrowLeft, Code2, Zap, Monitor, Settings } from 'lucide-react'
import Link from 'next/link'

export default function TestEnhancedCodingPage() {
  const [currentCode, setCurrentCode] = useState('')
  const [selectedDemo, setSelectedDemo] = useState('python-coding')

  const demoQuestions = {
    'python-coding': {
      id: 'demo-python-1',
      question: 'Write a function that finds the two numbers in an array that add up to a target sum. Return their indices.',
      type: 'pure_coding' as const,
      language: 'python',
      code_template: `def two_sum(nums, target):
    """
    Given an array of integers nums and an integer target,
    return indices of the two numbers such that they add up to target.
    
    Args:
        nums: List of integers
        target: Target sum
        
    Returns:
        List of two indices
        
    Example:
        Input: nums = [2,7,11,15], target = 9
        Output: [0,1] (because nums[0] + nums[1] = 2 + 7 = 9)
    """
    # Your solution here
    pass

# Test cases
if __name__ == "__main__":
    test_cases = [
        ([2, 7, 11, 15], 9),
        ([3, 2, 4], 6),
        ([3, 3], 6)
    ]
    
    for nums, target in test_cases:
        result = two_sum(nums, target)
        print(f"Input: {nums}, Target: {target}")
        print(f"Output: {result}")
        print("---")`,
      task_instruction: 'Implement the two_sum function that returns the indices of two numbers that add up to the target.',
      expected_behavior: 'Function should return a list containing exactly two indices.',
      input_example: 'nums = [2, 7, 11, 15], target = 9',
      expected_output: '[0, 1]'
    },
    'javascript-debugging': {
      id: 'demo-js-1',
      question: 'Debug this JavaScript function that should calculate the factorial of a number, but it has several bugs.',
      type: 'debugging' as const,
      language: 'javascript',
      code: `function factorial(n) {
    // Bug 1: Missing base case check for negative numbers
    if (n = 0) {  // Bug 2: Assignment instead of comparison
        return 1;
    }
    
    // Bug 3: Missing return statement
    n * factorial(n - 1);  // Bug 4: Should be n-1, but missing proper recursion handling
}

// Test the function
console.log("Factorial of 5:", factorial(5));
console.log("Factorial of 0:", factorial(0));
console.log("Factorial of -1:", factorial(-1));  // This should handle negative input gracefully`,
      task_instruction: 'Find and fix all the bugs in this factorial function.',
      expected_behavior: 'Function should correctly calculate factorial for non-negative integers and handle edge cases.',
      input_example: 'factorial(5)',
      expected_output: '120'
    },
    'java-algorithm': {
      id: 'demo-java-1',
      question: 'Implement a binary search algorithm that returns the index of a target element in a sorted array.',
      type: 'pure_coding' as const,
      language: 'java',
      code_template: `public class BinarySearch {
    /**
     * Performs binary search on a sorted array
     * 
     * @param arr Sorted array of integers
     * @param target Target value to search for
     * @return Index of target if found, -1 otherwise
     */
    public static int binarySearch(int[] arr, int target) {
        // TODO: Implement binary search algorithm
        // Hint: Use two pointers (left and right) and narrow down the search space
        
        return -1; // Placeholder
    }
    
    public static void main(String[] args) {
        int[] testArray = {1, 3, 5, 7, 9, 11, 13, 15, 17, 19};
        
        // Test cases
        System.out.println("Array: " + java.util.Arrays.toString(testArray));
        System.out.println("Search for 7: " + binarySearch(testArray, 7));
        System.out.println("Search for 1: " + binarySearch(testArray, 1));
        System.out.println("Search for 19: " + binarySearch(testArray, 19));
        System.out.println("Search for 4: " + binarySearch(testArray, 4));
    }
}`,
      task_instruction: 'Implement an efficient binary search with O(log n) time complexity.',
      expected_behavior: 'Function should return the correct index for existing elements and -1 for non-existing elements.',
      input_example: 'arr = [1,3,5,7,9], target = 7',
      expected_output: '3'
    },
    'cpp-data-structures': {
      id: 'demo-cpp-1',
      question: 'Implement a simple stack data structure using a dynamic array with push, pop, top, and empty operations.',
      type: 'pure_coding' as const,
      language: 'cpp',
      code_template: `#include <iostream>
#include <vector>
#include <stdexcept>

class Stack {
private:
    std::vector<int> data;
    
public:
    /**
     * Push an element onto the stack
     */
    void push(int value) {
        // TODO: Implement push operation
    }
    
    /**
     * Remove and return the top element
     */
    int pop() {
        // TODO: Implement pop operation
        // Throw std::runtime_error if stack is empty
        throw std::runtime_error("Stack is empty");
    }
    
    /**
     * Return the top element without removing it
     */
    int top() {
        // TODO: Implement top operation
        // Throw std::runtime_error if stack is empty
        throw std::runtime_error("Stack is empty");
    }
    
    /**
     * Check if stack is empty
     */
    bool empty() {
        // TODO: Implement empty check
        return true;
    }
    
    /**
     * Get the size of the stack
     */
    size_t size() {
        return data.size();
    }
};

int main() {
    Stack stack;
    
    // Test the stack implementation
    std::cout << "Stack is empty: " << (stack.empty() ? "true" : "false") << std::endl;
    
    // Push some elements
    stack.push(10);
    stack.push(20);
    stack.push(30);
    
    std::cout << "Stack size: " << stack.size() << std::endl;
    std::cout << "Top element: " << stack.top() << std::endl;
    
    // Pop elements
    std::cout << "Popped: " << stack.pop() << std::endl;
    std::cout << "Popped: " << stack.pop() << std::endl;
    
    std::cout << "Stack size after pops: " << stack.size() << std::endl;
    std::cout << "Top element: " << stack.top() << std::endl;
    
    return 0;
}`,
      task_instruction: 'Complete the Stack class implementation with proper error handling.',
      expected_behavior: 'Stack should support push, pop, top, and empty operations with proper exception handling.',
      input_example: 'push(10), push(20), top()',
      expected_output: '20'
    }
  }

  const demos = [
    { id: 'python-coding', name: 'Python - Two Sum', icon: '🐍', difficulty: 'Medium' },
    { id: 'javascript-debugging', name: 'JavaScript - Debug Factorial', icon: '🟨', difficulty: 'Easy' },
    { id: 'java-algorithm', name: 'Java - Binary Search', icon: '☕', difficulty: 'Medium' },
    { id: 'cpp-data-structures', name: 'C++ - Stack Implementation', icon: '⚡', difficulty: 'Hard' }
  ]

  const currentQuestion = demoQuestions[selectedDemo as keyof typeof demoQuestions]

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Header */}
      <div className="border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link 
                href="/technical-assessment"
                className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-zinc-800 transition-colors text-gray-400 hover:text-white"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Assessment
              </Link>
              <div className="w-px h-6 bg-zinc-700" />
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                  <Code2 className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-xl font-semibold">Enhanced Coding Environment</h1>
                  <p className="text-sm text-gray-400">Professional coding interface demo</p>
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-sm">
                <Zap className="w-4 h-4 text-green-400" />
                <span className="text-green-400">Monaco Editor</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Monitor className="w-4 h-4 text-blue-400" />
                <span className="text-blue-400">IntelliSense</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Settings className="w-4 h-4 text-purple-400" />
                <span className="text-purple-400">Professional Features</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-6">
        {/* Demo Selector */}
        <div className="mb-6">
          <h2 className="text-lg font-semibold mb-4 text-white">Choose a Demo Question</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {demos.map((demo) => (
              <motion.button
                key={demo.id}
                onClick={() => setSelectedDemo(demo.id)}
                className={`p-4 rounded-xl border transition-all ${
                  selectedDemo === demo.id
                    ? 'border-blue-500 bg-blue-500/10'
                    : 'border-zinc-700 bg-zinc-800/50 hover:border-zinc-600'
                }`}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <div className="text-left">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl">{demo.icon}</span>
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      demo.difficulty === 'Easy' ? 'bg-green-500/20 text-green-400' :
                      demo.difficulty === 'Medium' ? 'bg-yellow-500/20 text-yellow-400' :
                      'bg-red-500/20 text-red-400'
                    }`}>
                      {demo.difficulty}
                    </span>
                  </div>
                  <h3 className="font-medium text-white mb-1">{demo.name}</h3>
                  <p className="text-xs text-gray-400">
                    {demo.id.includes('debugging') ? 'Find and fix bugs' : 
                     demo.id.includes('algorithm') ? 'Implement algorithm' : 'Write solution'}
                  </p>
                </div>
              </motion.button>
            ))}
          </div>
        </div>

        {/* Enhanced Coding Environment */}
        <motion.div
          key={selectedDemo}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mb-6"
        >
          <EnhancedCodingEnvironment
            question={currentQuestion}
            onCodeChange={setCurrentCode}
          />
        </motion.div>

        {/* Current Code Display */}
        {currentCode && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="bg-zinc-900 rounded-xl border border-zinc-800 p-6"
          >
            <h3 className="text-lg font-medium mb-4 text-white flex items-center gap-2">
              <Code2 className="w-5 h-5 text-blue-400" />
              Current Code (Auto-saved)
            </h3>
            <pre className="bg-zinc-800 p-4 rounded-lg text-sm font-mono overflow-x-auto text-gray-300 border border-zinc-700">
              {currentCode}
            </pre>
          </motion.div>
        )}

        {/* Features Overview */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6">
            <div className="w-12 h-12 bg-blue-500/20 rounded-lg flex items-center justify-center mb-4">
              <Code2 className="w-6 h-6 text-blue-400" />
            </div>
            <h3 className="text-lg font-semibold mb-2 text-white">Monaco Editor</h3>
            <p className="text-gray-400 text-sm">
              Professional VS Code-quality editor with syntax highlighting, code folding, and minimap.
            </p>
          </div>

          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6">
            <div className="w-12 h-12 bg-green-500/20 rounded-lg flex items-center justify-center mb-4">
              <Zap className="w-6 h-6 text-green-400" />
            </div>
            <h3 className="text-lg font-semibold mb-2 text-white">IntelliSense</h3>
            <p className="text-gray-400 text-sm">
              Smart autocompletion, error detection, and code suggestions for multiple programming languages.
            </p>
          </div>

          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6">
            <div className="w-12 h-12 bg-purple-500/20 rounded-lg flex items-center justify-center mb-4">
              <Monitor className="w-6 h-6 text-purple-400" />
            </div>
            <h3 className="text-lg font-semibold mb-2 text-white">HackerRank-Style Layout</h3>
            <p className="text-gray-400 text-sm">
              Collapsible question panel, full-screen mode, and professional layout for optimal coding experience.
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  )
} 
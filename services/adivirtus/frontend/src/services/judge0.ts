interface Judge0Submission {
  source_code: string;
  language_id: number;
  stdin?: string;
}

interface Judge0Result {
  token: string;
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

interface Judge0Language {
  id: number;
  name: string;
}

// Language mapping for common languages to Judge0 IDs
export const LANGUAGE_MAP: Record<string, number> = {
  // Common languages
  'python': 71,
  'python3': 71,
  'javascript': 63,
  'js': 63,
  'typescript': 74,
  'ts': 74,
  'java': 62,
  'c': 50,
  'cpp': 54,
  'c++': 54,
  'csharp': 51,
  'c#': 51,
  'go': 60,
  'rust': 73,
  'php': 68,
  'ruby': 72,
  'swift': 83,
  'kotlin': 78,
  'scala': 81,
  
  // Web technologies
  'html': 43,
  'css': 43,
  
  // Shell/System
  'bash': 46,
  'shell': 46,
  
  // Functional
  'haskell': 61,
  'clojure': 86,
  'erlang': 58,
  
  // Database
  'sql': 82,
};

export class Judge0Service {
  private baseUrl: string;
  
  constructor() {
    this.baseUrl = process.env.NEXT_PUBLIC_JUDGE0_URL || 'http://localhost:2358';
  }

  /**
   * Get language ID from language name
   */
  getLanguageId(language: string): number {
    const normalizedLang = language.toLowerCase().replace(/[^a-z0-9]/g, '');
    return LANGUAGE_MAP[normalizedLang] || LANGUAGE_MAP[language.toLowerCase()] || 71; // Default to Python
  }

  /**
   * Submit code for execution
   */
  async submitCode(submission: Judge0Submission): Promise<string> {
    try {
      const response = await fetch(`${this.baseUrl}/submissions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(submission),
      });

      if (!response.ok) {
        throw new Error(`Judge0 submission failed: ${response.status}`);
      }

      const result = await response.json();
      return result.token;
    } catch (error) {
      console.error('Judge0 submission error:', error);
      throw new Error('Failed to submit code for execution');
    }
  }

  /**
   * Get execution result by token
   */
  async getResult(token: string): Promise<Judge0Result> {
    try {
      const response = await fetch(`${this.baseUrl}/submissions/${token}`);

      if (!response.ok) {
        throw new Error(`Judge0 result fetch failed: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Judge0 result fetch error:', error);
      throw new Error('Failed to fetch execution result');
    }
  }

  /**
   * Execute code and wait for result
   */
  async executeCode(
    sourceCode: string, 
    language: string, 
    stdin?: string
  ): Promise<Judge0Result> {
    const languageId = this.getLanguageId(language);
    
    const submission: Judge0Submission = {
      source_code: sourceCode,
      language_id: languageId,
      stdin: stdin || '',
    };

    // Submit code
    const token = await this.submitCode(submission);

    // Poll for result with exponential backoff
    let attempts = 0;
    const maxAttempts = 30; // Max 30 seconds
    
    while (attempts < maxAttempts) {
      const result = await this.getResult(token);
      
      // Check if execution is complete
      if (result.status.id >= 3) { // 3+ means completed (success or error)
        return result;
      }
      
      // Wait before next poll (exponential backoff)
      const delay = Math.min(1000 * Math.pow(1.2, attempts), 3000);
      await new Promise(resolve => setTimeout(resolve, delay));
      attempts++;
    }
    
    throw new Error('Code execution timed out');
  }

  /**
   * Get available languages
   */
  async getLanguages(): Promise<Judge0Language[]> {
    try {
      const response = await fetch(`${this.baseUrl}/languages`);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch languages: ${response.status}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Judge0 languages fetch error:', error);
      return [];
    }
  }

  /**
   * Test Judge0 connection
   */
  async testConnection(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/languages`);
      return response.ok;
    } catch (error) {
      console.error('Judge0 connection test failed:', error);
      return false;
    }
  }
}

export const judge0Service = new Judge0Service(); 
# Judge0 Live Coding Environment Integration

## Overview

This integration adds a **live coding environment** to the technical assessment page, enabling users to write, execute, and test code directly in the browser for coding questions (`pure_coding` and `debugging` types).

## Architecture

### Components

1. **Judge0 Service** (`frontend/src/services/judge0.ts`)
   - Handles code execution via Judge0 API
   - Manages language mapping and submission polling
   - Supports 40+ programming languages

2. **CodingEnvironment Component** (`frontend/src/components/assessment/questions/CodingEnvironment.tsx`)
   - Interactive code editor with syntax highlighting simulation
   - Real-time code execution and result display
   - Language selection and input/output handling

3. **Modified SkillCompetencyTest** (`frontend/src/components/skill-competency/SkillCompetencyTest.tsx`)
   - Conditionally renders CodingEnvironment for coding questions
   - Maintains existing textarea interface for text-based questions

## Features

### Supported Languages
- **Python** (71), **JavaScript** (63), **TypeScript** (74)
- **Java** (62), **C/C++** (50/54), **C#** (51)
- **Go** (60), **Rust** (73), **PHP** (68), **Ruby** (72)
- **Swift** (83), **Kotlin** (78), **Scala** (81)
- And many more...

### Coding Environment Features
- 🎯 **Language Detection**: Automatically selects language based on question
- 🚀 **Live Execution**: Run code and see results instantly
- 📝 **Code Templates**: Pre-populated templates for different languages
- 🐛 **Debugging Support**: Shows buggy code for debugging questions
- 📊 **Execution Metrics**: Time, memory usage, and status information
- 🔄 **Code Reset**: Reset to original template/buggy code
- 📋 **Copy Code**: Copy code to clipboard
- 💾 **Auto-save**: Automatic saving of code changes

### Question Types Supported
- **Pure Coding**: Questions with `type: "pure_coding"`
- **Debugging**: Questions with `type: "debugging"`
- **Mixed**: Seamlessly handles both coding and text-based questions

## Setup Instructions

### 1. Judge0 Installation

Judge0 is already set up in your environment at:
```bash
~/code/judge0-setup/judge0-v1.13.0/
```

**Start Judge0:**
```bash
cd ~/code/judge0-setup/judge0-v1.13.0
docker compose up -d
```

**Check Status:**
```bash
docker compose ps
```

**Stop Judge0:**
```bash
docker compose down
```

### 2. Environment Configuration

Add to your `frontend/.env.local` file:
```bash
NEXT_PUBLIC_JUDGE0_URL=http://localhost:2358
```

### 3. Test Integration

Visit the test page to verify everything works:
```
http://localhost:3000/test-judge0
```

## Usage in Technical Assessment

### For Developers

The integration is **automatic**. When a question has:
- `type: "pure_coding"` OR `type: "debugging"`

The system will:
1. Display the CodingEnvironment instead of a textarea
2. Load appropriate code template or buggy code
3. Allow users to execute code and see results
4. Save the final code as the user's answer

### Question Structure

Questions should include these fields for optimal coding experience:

```typescript
{
  id: "q1",
  type: "pure_coding", // or "debugging"
  question: "Write a function that...",
  language: "python", // Optional, defaults to Python
  code_template: "def solution():\n    pass", // For pure_coding
  code: "def buggy_function():\n    return 1 + '1'", // For debugging
  task_instruction: "Create a function that returns...",
  expected_behavior: "Function should output...",
  input_example: "Input: [1, 2, 3]",
  expected_output: "Output: 6"
}
```

## Technical Details

### Judge0 API Integration

**Submission Flow:**
1. User writes code in CodingEnvironment
2. Clicks "Run Code" button
3. Code is sent to Judge0 API (`POST /submissions`)
4. System polls for results (`GET /submissions/{token}`)
5. Results displayed with syntax highlighting

**Error Handling:**
- Connection failures gracefully handled
- Compilation errors shown with details
- Runtime errors displayed with stack traces
- Timeouts handled with appropriate messages

### Language Mapping

The service automatically maps common language names to Judge0 language IDs:
```typescript
'python' -> 71
'javascript' -> 63
'java' -> 62
'cpp' -> 54
// ... and more
```

### Performance

- **Execution Timeout**: 30 seconds maximum
- **Polling Strategy**: Exponential backoff for results
- **Memory Limit**: Set by Judge0 configuration
- **Concurrent Executions**: Handled by Judge0 workers

## Security Considerations

### Judge0 Configuration
- **Network Access**: Disabled in questions (`ENABLE_NETWORK=false`)
- **Resource Limits**: Memory and time limits enforced
- **Sandboxing**: Judge0 runs code in isolated containers
- **Input Validation**: All code submissions are validated

### Frontend Security
- **CORS**: Judge0 configured for localhost origins only
- **Input Sanitization**: Code is escaped before display
- **Rate Limiting**: Judge0 has built-in rate limiting

## Troubleshooting

### Common Issues

**1. "Code execution service is not available"**
- Check if Judge0 is running: `docker compose ps`
- Verify Judge0 URL in environment variables
- Test connectivity: `curl http://localhost:2358/languages`

**2. Code execution hangs**
- Check Judge0 worker containers are running
- Restart Judge0: `docker compose restart`
- Check logs: `docker compose logs server`

**3. Language not found**
- Verify language name in `LANGUAGE_MAP`
- Check Judge0 supported languages: `curl http://localhost:2358/languages`

### Debugging Commands

```bash
# Check Judge0 status
cd ~/code/judge0-setup/judge0-v1.13.0
docker compose ps

# View Judge0 logs
docker compose logs server
docker compose logs workers

# Test Judge0 API
curl http://localhost:2358/languages
curl -X POST http://localhost:2358/submissions \
  -H 'Content-Type: application/json' \
  -d '{"source_code": "print(\"Hello World\")", "language_id": 71}'

# Restart Judge0
docker compose restart
```

## Future Enhancements

### Planned Features
- **Advanced Editor**: Monaco Editor integration for better syntax highlighting
- **Multiple Test Cases**: Run code against multiple test cases
- **Code Quality Analysis**: Integration with linting tools
- **Collaborative Editing**: Real-time collaborative coding
- **Code Snippets**: Pre-built code snippet library

### StackBlitz Integration
For web development questions (HTML/CSS/JavaScript), we can integrate StackBlitz WebContainers:
- Full npm ecosystem support
- Real-time preview for web apps
- MERN stack support
- No backend required

## Monitoring and Analytics

### Metrics Tracked
- Code execution success rate
- Average execution time
- Most used programming languages
- Common error patterns
- User engagement with coding questions

### Performance Monitoring
Judge0 provides built-in metrics accessible via:
- Container logs
- Execution time tracking
- Memory usage statistics
- Error rate monitoring

## API Reference

### Judge0Service Methods

```typescript
// Test connection
await judge0Service.testConnection(): Promise<boolean>

// Execute code with automatic polling
await judge0Service.executeCode(
  sourceCode: string,
  language: string,
  stdin?: string
): Promise<Judge0Result>

// Get language ID from name
judge0Service.getLanguageId(language: string): number

// Get available languages
await judge0Service.getLanguages(): Promise<Judge0Language[]>
```

### CodingEnvironment Props

```typescript
interface CodingEnvironmentProps {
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
```

## Conclusion

The Judge0 integration provides a **production-ready live coding environment** that enhances the technical assessment experience with:

✅ **Multi-language support** (40+ languages)  
✅ **Real-time code execution**  
✅ **Seamless UI integration**  
✅ **Robust error handling**  
✅ **Security best practices**  
✅ **Easy setup and maintenance**

The integration is **fully backward compatible** and automatically activates for coding questions while preserving the existing interface for text-based questions. 
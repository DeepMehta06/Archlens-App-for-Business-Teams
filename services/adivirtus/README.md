# AdiVirtus AI Technical Assessment Platform

## Overview

AdiVirtus AI is an advanced technical assessment platform that provides AI-powered skill evaluation, gap analysis, and interactive learning assistance. The platform combines intelligent chatbot capabilities with sophisticated code execution environments to deliver comprehensive technical assessments and personalized insights.

## Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Frontend      │    │   Backend API    │    │   AI Services   │
│   React/Next.js │────│   Django REST    │────│   OpenAI GPT-4   │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                              │                         │
                              │                         │
                       ┌──────────────────┐    ┌─────────────────┐
                       │   Supabase DB    │    │   Judge0 API    │
                       │   PostgreSQL     │    │  Code Execution │
                       └──────────────────┘    └─────────────────┘
```

## Features

### ✅ Core Assessment Features

1. **Technical Skill Assessment**
   - AI-generated questions using CrewAI and GPT-4
   - Multiple question types: multiple choice, coding, debugging, scenario-based
   - Dynamic difficulty adjustment based on user performance
   - Comprehensive skill coverage across technical, soft skills, domain knowledge, and SOPs

2. **Interactive Code Execution**
   - Judge0 integration for real-time code testing
   - Support for 20+ programming languages (Python, JavaScript, Java, C++, etc.)
   - Live code editor with syntax highlighting using Monaco Editor
   - Real-time execution results with stdout, stderr, and performance metrics
   - Code debugging environment with error analysis

3. **Skill Gap Analysis**
   - AI-powered competency evaluation using advanced algorithms
   - Multi-dimensional skill assessment across various domains
   - Root cause analysis for skill deficiencies
   - Priority-based gap recommendations with business impact assessment
   - Detailed progress tracking and improvement suggestions

4. **HR Analytics Dashboard**
   - Organization-wide skill metrics and competency tracking
   - Team analytics with department-wise skill breakdown
   - Critical gap identification across all skill categories
   - Employee competency distribution charts and heatmaps
   - Real-time data visualization with WebSocket integration

### ✅ AI Chat Assistant

1. **Intelligent Learning Assistant**
   - AI-powered chatbot for personalized learning guidance
   - Real-time conversation with streaming responses
   - Context-aware responses based on user's skill profile and assessment history
   - Voice input support with speech-to-text transcription
   - File upload capabilities for document analysis

2. **RAG-Powered Insights**
   - Retrieval-Augmented Generation for accurate, contextual responses
   - Integration with user's learning profile and assessment data
   - Personalized recommendations based on skill gaps and progress
   - Interactive preset questions for quick insights

3. **Multi-Modal Interaction**
   - Text-based conversations with markdown rendering
   - Voice recording and transcription capabilities
   - File upload and analysis for educational content
   - Session management with conversation history

### ✅ Advanced Code Execution

1. **Judge0 Integration**
   - Real-time code execution in 20+ programming languages
   - Secure sandboxed execution environment
   - Performance metrics (execution time, memory usage)
   - Comprehensive error handling and debugging support

2. **Enhanced Coding Environment**
   - Monaco Editor with advanced features (IntelliSense, error detection)
   - Collapsible panels for optimal workspace management
   - Custom themes and font size adjustment
   - Full-screen coding mode for immersive experience
   - Code templates and debugging scenarios

3. **Language Support**
   - Python, JavaScript, TypeScript, Java, C++, C#
   - Go, Rust, PHP, Ruby, Swift, Kotlin, Scala
   - SQL, HTML, CSS, and shell scripting
   - Automatic language detection and syntax highlighting

## API Endpoints

### Assessment APIs

#### Technical Assessment Upload
- **POST** `/api/assessments/upload-technical-assessment/`
- **Body**: FormData with resume, job description, SOP, domain knowledge
- **Response**: Assessment creation and processing status

#### Gap Analysis
- **GET** `/api/gap-analysis/[id]/`
- **Response**: Comprehensive skill gap analysis data

#### Skills Competency Test
- **GET** `/api/skill-competency-test/questions/`
- **Response**: AI-generated questions based on skill gaps

### Chat APIs

#### Chat Sessions
- **GET** `/api/chat/sessions/`
- **Response**: List of user's chat sessions

#### Send Message
- **POST** `/api/chat/sessions/{session_id}/send_message/`
- **Body**: `{ "message": "string" }`
- **Response**: User message and AI response

#### Stream Message
- **POST** `/api/chat/sessions/{session_id}/stream_message/`
- **Body**: `{ "message": "string" }`
- **Response**: Server-sent events stream with AI response chunks

### Code Execution APIs

#### Judge0 Integration
- **POST** `/submissions`
- **Body**: `{ "source_code": "string", "language_id": number, "stdin": "string" }`
- **Response**: Execution token for result polling

#### Get Execution Result
- **GET** `/submissions/{token}`
- **Response**: Code execution results with output, errors, and performance metrics

## Database Schema

### Core Assessment Tables
```sql
-- Assessment submissions
assessment_submission:
- id: UUID (Primary Key)
- user_id: UUID (Foreign Key)
- resume_file: TEXT
- job_description_file: TEXT
- status: ENUM('processing', 'completed', 'failed')
- created_at/updated_at: TIMESTAMP

-- Skill gap analysis
baseline_skill_matrix:
- id: UUID (Primary Key)
- user_id: UUID (Foreign Key)
- skill_type: ENUM('technical_skills', 'soft_skills', 'domain_knowledge', 'sop')
- skill_name: VARCHAR(255)
- current_level: DECIMAL(5,2)
- required_level: DECIMAL(5,2)
- gap_percentage: DECIMAL(5,2)
```

### Chat System Tables
```sql
-- Chat sessions
chat_sessions:
- id: UUID (Primary Key)
- user_id: UUID (Foreign Key)
- title: VARCHAR(255)
- created_at/updated_at: TIMESTAMP

-- Chat messages
chat_messages:
- id: UUID (Primary Key)
- session_id: UUID (Foreign Key)
- user_id: UUID (Foreign Key)
- role: ENUM('user', 'assistant')
- content: TEXT
- metadata: JSONB
- created_at: TIMESTAMP
```

## Installation & Setup

### 1. Frontend Setup (Next.js 15)
```bash
cd frontend
npm install

# Environment variables
cp .env.example .env.local
# Add:
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000
NEXT_PUBLIC_JUDGE0_URL=http://localhost:2358
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key

npm run dev
```

### 2. Backend Setup (Django 5.2)
```bash
cd backend
source venv/bin/activate  # Always activate venv first
pip install -r requirements.txt

# Environment variables
cp .env.example .env
# Add:
OPENAI_API_KEY=your_openai_key
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_KEY=your_service_key
GROQ_API_KEY=your_groq_key

python manage.py migrate
python manage.py runserver
```

### 3. Judge0 Setup (Code Execution)
```bash
# Judge0 is already set up in your environment at:
cd ~/code/judge0-setup/judge0-v1.13.0/

# Start Judge0 services
docker compose up -d

# Check status
docker compose ps

# Test connectivity
curl http://localhost:2358/languages
```

### 4. Database Setup (Supabase)
```bash
# Apply migrations using Supabase MCP
supabase mcp

# Tables automatically created:
# - assessment_submission
# - baseline_skill_matrix  
# - chat_sessions
# - chat_messages
# - sct_initial (skill competency test)
```

## Tech Stack

### Frontend Technologies
- **Next.js 15** with App Router and Server Components
- **React 19** with hooks and context for state management
- **TypeScript** for type safety and developer experience
- **Tailwind CSS 4** with custom design system
- **Framer Motion** for smooth animations and transitions
- **Monaco Editor** for advanced code editing capabilities
- **React Query** for efficient API state management

### Backend Technologies
- **Django 5.2** with REST Framework for API development
- **CrewAI** for AI agent orchestration and task management
- **OpenAI GPT-4** for content generation and chat responses
- **Supabase** for authentication, database, and real-time features
- **Judge0** for secure code execution and testing

### AI & ML Stack
- **OpenAI GPT-4** for natural language processing and generation
- **CrewAI** for multi-agent AI workflows and task coordination
- **LiteLLM** for model management and fallback strategies
- **RAG (Retrieval-Augmented Generation)** for context-aware responses

## Usage Examples

### Chat Integration
```typescript
// Send a message to the AI assistant
const response = await ChatAPI.sendMessage(sessionId, "What are my skill gaps?");

// Stream AI responses for real-time interaction
const stream = await ChatAPI.streamMessage(sessionId, "Help me improve Python skills");
```

### Code Execution
```typescript
// Execute Python code with Judge0
const result = await judge0Service.executeCode(
  'print("Hello, World!")',
  'python',
  '' // stdin
);

console.log(result.stdout); // "Hello, World!"
console.log(result.time);   // Execution time
console.log(result.memory); // Memory usage
```

### Assessment Integration
```typescript
// Upload technical assessment documents
const formData = new FormData();
formData.append('resume', resumeFile);
formData.append('job_description', jobFile);

const response = await fetch('/api/assessments/upload-technical-assessment/', {
  method: 'POST',
  body: formData,
  headers: { 'Authorization': `Bearer ${token}` }
});
```

## Testing

### Code Execution Testing
Visit the Judge0 test page to verify integration:
```
http://localhost:3000/test-judge0
```

### Chat System Testing
Access the chat interface:
```
http://localhost:3000/chat
```

### Assessment Flow Testing
Complete technical assessment:
```
http://localhost:3000/technical-assessment
```

## Error Handling

### Common Scenarios
1. **Judge0 Connection Issues**: Graceful fallback with informative error messages
2. **AI Service Failures**: Automatic retry with exponential backoff
3. **File Upload Errors**: Comprehensive validation and user feedback
4. **Database Connection**: Connection pooling and retry mechanisms

### Debugging
```bash
# Check Judge0 status
cd ~/code/judge0-setup/judge0-v1.13.0 && docker compose ps

# View backend logs
cd backend && tail -f server.log

# Test API endpoints
curl -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/chat/sessions/
```

## Security

### Code Execution Security
- **Sandboxed Environment**: Judge0 runs code in isolated Docker containers
- **Resource Limits**: Memory and time limits enforced for all executions
- **Network Isolation**: No external network access during code execution
- **Input Validation**: All code submissions are validated and sanitized

### API Security
- **JWT Authentication**: Secure token-based authentication via Supabase
- **Rate Limiting**: Built-in rate limiting for API endpoints
- **CORS Configuration**: Proper CORS setup for cross-origin requests
- **Input Sanitization**: All user inputs are validated and escaped

### Data Security
- **Encryption**: All data encrypted in transit and at rest
- **Row Level Security**: Supabase RLS policies for data access control
- **Audit Logging**: Comprehensive logging for security monitoring
- **Privacy Controls**: User data handling compliant with privacy standards

## Performance

### Frontend Optimization
- **Code Splitting**: Automatic code splitting with Next.js
- **Image Optimization**: Next.js Image component with lazy loading
- **Caching**: Aggressive caching strategies for API responses
- **Bundle Analysis**: Regular bundle size monitoring and optimization

### Backend Optimization
- **Database Indexing**: Optimized database queries with proper indexing
- **Connection Pooling**: Efficient database connection management
- **Caching Layer**: Redis caching for frequently accessed data
- **Async Processing**: Background task processing for heavy operations

## Contributing

### Development Workflow
1. Fork the repository
2. Create a feature branch
3. Make changes and add tests
4. Submit a pull request

### Code Standards
- **TypeScript**: Strict type checking enabled
- **ESLint**: Code linting with custom rules
- **Prettier**: Consistent code formatting
- **Testing**: Unit and integration tests required

## License

This project is licensed under the MIT License - see the LICENSE file for details. 
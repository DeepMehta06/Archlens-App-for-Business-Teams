"""
Document Generator Agent for Learning Paths

This agent generates comprehensive educational documents for learning path nodes
using AI to create personalized learning content in markdown format.
"""

import os
import json
import logging
from typing import Dict, List, Optional, Any
from datetime import datetime
from crewai import Agent, Task, Crew
from crewai_tools import tool
from supabase import create_client, Client
import re
from dotenv import load_dotenv

# Import LiteLLM utilities
from ..utils.llm_utils import create_optimized_chat_llm, disable_token_callbacks

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Load environment variables
load_dotenv()

class DocumentGeneratorAgent:
    """
    AI agent for generating educational document content using CrewAI
    with intelligent content curation and markdown formatting.
    """
    
    def __init__(self):
        """Initialize the document generator agent with API clients"""
        # Disable token callbacks before initialization
        disable_token_callbacks()
        
        self.openai_api_key = os.getenv('OPENAI_API_KEY')
        self.supabase_url = os.getenv('SUPABASE_URL')
        self.supabase_service_key = os.getenv('SUPABASE_SERVICE_KEY')
        
        if not self.openai_api_key:
            raise ValueError("OPENAI_API_KEY environment variable is required")
            
        # Initialize Supabase client
        if self.supabase_url and self.supabase_service_key:
            self.supabase = create_client(self.supabase_url, self.supabase_service_key)
            logger.info("Supabase client initialized successfully")
        else:
            logger.error("Supabase credentials not found")
            self.supabase = None
        
        logger.info("DocumentGeneratorAgent initialized with LiteLLM configuration")

    def create_educational_content_writer(self) -> Agent:
        """Create the educational content writer agent"""
        return Agent(
            role="Educational Content Writer & Instructional Designer",
            goal="Create comprehensive, engaging, and pedagogically sound learning documents that effectively bridge skill gaps through clear explanations, practical examples, and progressive learning",
            backstory="""You are an expert educational content writer with deep expertise in 
            instructional design, cognitive load theory, and adult learning principles. You have
            years of experience creating technical documentation, training materials, and 
            educational content that transforms complex concepts into clear, digestible learning
            experiences. You understand how to structure content for maximum retention and 
            practical application.""",
            verbose=False,  # Disable verbose to reduce callback usage
            memory=False,   # Disable memory to avoid token counting
            allow_delegation=False,
            max_execution_time=300,  # 5 minutes max
            step_callback=None,  # Disable step callbacks
            task_callback=None,  # Disable task callbacks
            llm=create_optimized_chat_llm("gpt-4.1-nano-2025-04-14", temperature=0.3)
        )

    def create_document_generation_task(self, agent: Agent, learning_context: Dict) -> Task:
        """Create a task for generating educational content"""
        
        scope = learning_context.get('scope', 'No scope provided')
        description = learning_context.get('description', 'No description provided')
        learning_objectives = learning_context.get('learning_objectives', [])
        key_concepts = learning_context.get('key_concepts', [])
        prerequisites = learning_context.get('prerequisites', [])
        content_context = learning_context.get('content_context', {})
        difficulty_level = learning_context.get('difficulty_level', 'intermediate')
        estimated_duration = learning_context.get('estimated_duration_minutes', 30)
        skill_name = learning_context.get('skill_name', 'Unknown Skill')
        skill_type = learning_context.get('skill_type', 'technical_skills')
        
        # Calculate target word count based on duration (average reading speed: 200-250 words per minute)
        target_words = max(800, int(estimated_duration * 225))  # Aim for 225 words per minute
        
        return Task(
            description=f"""
            Create a comprehensive educational document for learning the following skill/topic:

            **DOCUMENT REQUIREMENTS:**
            - Skill/Topic: {skill_name}
            - Skill Type: {skill_type}
            - Scope: {scope}
            - Description: {description}
            - Target Word Count: {target_words} words
            - Difficulty Level: {difficulty_level}
            - Estimated Read Time: {estimated_duration} minutes

            **LEARNING OBJECTIVES TO ADDRESS:**
            {json.dumps(learning_objectives, indent=2) if learning_objectives else "No specific objectives provided"}

            **KEY CONCEPTS TO COVER:**
            {json.dumps(key_concepts, indent=2) if key_concepts else "No specific concepts provided"}

            **PREREQUISITES:**
            {json.dumps(prerequisites, indent=2) if prerequisites else "No prerequisites specified"}

            **CONTENT CONTEXT:**
            {json.dumps(content_context, indent=2) if content_context else "No additional context provided"}

            **CONTENT GUIDELINES:**
            1. **Structure**: Use a clear hierarchical structure with headers, subheaders, and logical flow
            2. **Clarity**: Write in clear, concise language appropriate for the {difficulty_level} level
            3. **Examples**: Include practical examples and real-world applications
            4. **Engagement**: Use varied content types (lists, tables, code blocks, callouts)
            5. **Progression**: Build concepts progressively from basic to advanced
            6. **Retention**: Include summaries, key takeaways, and review sections

            **REQUIRED SECTIONS:**
            1. **Introduction** - Overview and learning objectives
            2. **Prerequisites Review** - Brief review of required knowledge
            3. **Core Content** - Main learning material organized by key concepts
            4. **Practical Examples** - Real-world applications and demonstrations
            5. **Implementation Guide** - Step-by-step guidance for practical application
            6. **Common Pitfalls** - What to avoid and troubleshooting tips
            7. **Summary & Next Steps** - Key takeaways and progression guidance

            **FORMATTING REQUIREMENTS:**
            - Use proper Markdown formatting
            - Include appropriate headers (##, ###, ####)
            - Use code blocks for technical content when relevant
            - Include bullet points and numbered lists for clarity
            - Add emphasis with **bold** and *italic* text
            - Include tables for comparisons or structured data
            - Use blockquotes for important notes or tips

            **SPECIAL CONSIDERATIONS FOR {skill_type.upper()}:**
            """ + self._get_skill_specific_guidelines(skill_type) + f"""

            **OUTPUT FORMAT:**
            Return ONLY a valid JSON object with this exact structure:
            {{
                "title": "Engaging document title",
                "summary": "Brief 2-3 sentence summary of the document",
                "markdown_content": "Complete markdown-formatted educational content",
                "sections": [
                    {{"title": "Section Name", "word_count": 150}},
                    {{"title": "Another Section", "word_count": 200}}
                ],
                "metadata": {{
                    "word_count": {target_words},
                    "estimated_read_time": {estimated_duration},
                    "includes_examples": true,
                    "includes_exercises": false,
                    "includes_code_snippets": true,
                    "difficulty_assessed": "{difficulty_level}",
                    "quality_indicators": [
                        "Clear structure",
                        "Practical examples",
                        "Progressive complexity"
                    ]
                }}
            }}
            """,
            agent=agent,
            expected_output="A comprehensive JSON object containing the educational document with markdown content and metadata"
        )

    def _get_skill_specific_guidelines(self, skill_type: str) -> str:
        """Get specific guidelines based on skill type"""
        guidelines = {
            'technical_skills': """
            - Include code examples with proper syntax highlighting
            - Provide step-by-step technical implementations
            - Include troubleshooting sections for common issues
            - Reference relevant tools, frameworks, and best practices
            - Include performance considerations and optimization tips
            """,
            'soft_skills': """
            - Include scenario-based examples and case studies
            - Provide practical communication templates
            - Include self-assessment techniques
            - Reference psychological principles and research
            - Include role-playing exercises and practice scenarios
            """,
            'domain_knowledge': """
            - Include industry-specific terminology and definitions
            - Provide regulatory and compliance information
            - Include current market trends and developments
            - Reference authoritative sources and standards
            - Include industry best practices and benchmarks
            """,
            'sop': """
            - Include detailed procedural steps and checklists
            - Provide compliance requirements and standards
            - Include quality control measures
            - Reference organizational policies and guidelines
            - Include escalation procedures and decision trees
            """
        }
        return guidelines.get(skill_type, "Focus on clarity, accuracy, and practical application.")

    def generate_document_for_learning_context(self, learning_context: Dict) -> Optional[Dict]:
        """
        Generate an educational document for the given learning context using direct OpenAI API.
        
        Args:
            learning_context: Dictionary containing node information and learning requirements
            
        Returns:
            Dict containing the generated document and metadata
        """
        try:
            skill_name = learning_context.get('skill_name', 'Unknown')
            logger.info(f"Starting direct document generation for: {skill_name}")
            
            # Disable token callbacks
            disable_token_callbacks()
            
            # Create optimized LLM instance
            from ..utils.llm_utils import create_optimized_chat_llm
            llm = create_optimized_chat_llm("gpt-4.1-nano-2025-04-14", temperature=0.3)
            
            # Build comprehensive prompt
            prompt = self._build_document_generation_prompt(learning_context)
            
            # Generate document directly with OpenAI
            try:
                logger.info("Generating document content...")
                response = llm.invoke(prompt)
                result_text = response.content if hasattr(response, 'content') else str(response)
                
                if not result_text or len(result_text) < 100:
                    logger.error("OpenAI returned insufficient content")
                    raise ValueError("Insufficient content generated")
                
                logger.info(f"Successfully generated {len(result_text)} characters of content")
                
            except Exception as api_error:
                logger.error(f"OpenAI API error: {str(api_error)}")
                raise api_error
            
            # Parse the result
            parsed_result = self._parse_generation_result(result_text, learning_context)
            
            if parsed_result:
                logger.info(f"Successfully generated document: {parsed_result.get('title', 'Untitled')}")
                return parsed_result
            else:
                logger.error("Failed to parse document generation result")
                raise ValueError("Failed to parse generated content")
                
        except Exception as e:
            logger.error(f"Error in document generation: {str(e)}")
            raise e  # Re-raise to handle at service level

    def _build_document_generation_prompt(self, learning_context: Dict) -> str:
        """Build a comprehensive prompt for document generation"""
        skill_name = learning_context.get('skill_name', 'Unknown Skill')
        scope = learning_context.get('scope', '')
        difficulty = learning_context.get('difficulty_level', 'intermediate')
        learning_objectives = learning_context.get('learning_objectives', [])
        key_concepts = learning_context.get('key_concepts', [])
        
        objectives_text = '\n'.join([f"- {obj}" for obj in learning_objectives]) if learning_objectives else "- Understand core concepts\n- Apply practical skills\n- Master best practices"
        concepts_text = ', '.join(key_concepts) if key_concepts else "fundamental concepts"
        
        return f"""You are an expert educational content writer. Generate a comprehensive learning document in JSON format.

**Topic**: {skill_name}
**Scope**: {scope}
**Difficulty Level**: {difficulty}
**Key Concepts**: {concepts_text}

**Learning Objectives**:
{objectives_text}

Generate a detailed educational document that covers the topic thoroughly. The document should be practical, engaging, and include examples.

**IMPORTANT**: Return ONLY a valid JSON object with this exact structure:

{{
    "title": "Clear, descriptive title for the document",
    "summary": "Brief 2-3 sentence summary of what the document covers",
    "markdown_content": "Full markdown content of the document (1500-2500 words)",
    "sections": [
        {{"title": "Section Name", "word_count": 200}},
        {{"title": "Another Section", "word_count": 300}}
    ],
    "metadata": {{
        "word_count": 2000,
        "estimated_read_time": 9,
        "includes_examples": true,
        "includes_exercises": false,
        "includes_code_snippets": true,
        "difficulty_assessed": "{difficulty}",
        "quality_indicators": ["Comprehensive coverage", "Practical examples", "Clear structure"]
    }}
}}

The markdown_content should be a complete learning document with:
- Clear introduction explaining what will be learned
- Well-structured sections with headers (##, ###)
- Practical examples and code snippets where relevant
- Bullet points and numbered lists for clarity
- Real-world applications
- Summary and next steps

Make it comprehensive, practical, and engaging for {difficulty} level learners."""

    def _parse_generation_result(self, result_str: str, learning_context: Dict) -> Optional[Dict]:
        """Parse the AI agent's document generation result"""
        try:
            # Extract JSON from the result string
            json_start = result_str.find('{')
            json_end = result_str.rfind('}') + 1
            
            if json_start == -1 or json_end == 0:
                raise ValueError("No JSON found in result")
            
            json_str = result_str[json_start:json_end]
            document_data = json.loads(json_str)
            
            # Validate required fields
            required_fields = ['title', 'markdown_content', 'metadata']
            for field in required_fields:
                if field not in document_data:
                    raise ValueError(f"Missing required field: {field}")
            
            # Enhance with calculated metrics
            markdown_content = document_data['markdown_content']
            word_count = len(markdown_content.split())
            estimated_read_time = max(1, word_count // 225)  # 225 words per minute
            
            # Update metadata with actual metrics
            document_data['metadata'].update({
                'actual_word_count': word_count,
                'actual_read_time': estimated_read_time,
                'content_quality_score': self._calculate_content_quality_score(document_data)
            })
            
            return document_data
            
        except (json.JSONDecodeError, ValueError) as e:
            logger.error(f"Error parsing document result: {str(e)}")
            # Return fallback document
            return self._create_fallback_document(learning_context)

    def _calculate_content_quality_score(self, document_data: Dict) -> float:
        """Calculate a quality score for the generated content"""
        try:
            score = 0.0
            markdown_content = document_data.get('markdown_content', '')
            metadata = document_data.get('metadata', {})
            
            # Content length appropriateness (0.3 weight)
            word_count = len(markdown_content.split())
            if 800 <= word_count <= 3000:
                score += 0.3
            elif word_count >= 500:
                score += 0.2
            
            # Structure quality (0.3 weight)
            headers_count = len(re.findall(r'^#+\s', markdown_content, re.MULTILINE))
            if headers_count >= 4:
                score += 0.3
            elif headers_count >= 2:
                score += 0.2
            
            # Code examples (0.2 weight) - if technical skill
            code_blocks = len(re.findall(r'```', markdown_content))
            if code_blocks >= 2:
                score += 0.2
            elif code_blocks >= 1:
                score += 0.1
            
            # Lists and formatting (0.2 weight)
            lists_count = len(re.findall(r'^\s*[-*+]\s', markdown_content, re.MULTILINE))
            if lists_count >= 5:
                score += 0.2
            elif lists_count >= 2:
                score += 0.1
            
            return min(1.0, score)
            
        except Exception:
            return 0.5  # Default moderate score

    def _create_fallback_document(self, learning_context: Dict) -> Dict:
        """Create a fallback document when AI generation fails"""
        skill_name = learning_context.get('skill_name', 'Learning Topic')
        scope = learning_context.get('scope', 'This document covers essential concepts.')
        difficulty = learning_context.get('difficulty_level', 'intermediate')
        
        fallback_content = f"""# {skill_name} - Learning Guide

## Introduction

This learning guide covers {skill_name.lower()} at the {difficulty} level.

{scope}

## Learning Objectives

By the end of this document, you will be able to:
- Understand the core concepts of {skill_name.lower()}
- Apply basic principles in practical situations
- Identify key terminology and best practices

## Core Concepts

### Fundamentals

{skill_name} involves several key concepts that are essential for understanding and practical application.

### Key Terminology

Understanding the vocabulary is crucial for effective learning and communication.

### Best Practices

Following established best practices ensures successful implementation and avoids common pitfalls.

## Practical Examples

Real-world examples help bridge the gap between theory and application.

## Implementation Guide

Step-by-step guidance for putting concepts into practice.

## Summary

This document provided an overview of {skill_name.lower()} including core concepts, practical examples, and implementation guidance.

## Next Steps

Continue your learning journey by exploring advanced topics and practicing the concepts covered in this guide.
"""

        return {
            'title': f"{skill_name} - Learning Guide",
            'summary': f"A comprehensive guide covering {skill_name.lower()} fundamentals and practical application.",
            'markdown_content': fallback_content,
            'sections': [
                {'title': 'Introduction', 'word_count': 50},
                {'title': 'Core Concepts', 'word_count': 150},
                {'title': 'Practical Examples', 'word_count': 100},
                {'title': 'Implementation Guide', 'word_count': 100},
                {'title': 'Summary', 'word_count': 50}
            ],
            'metadata': {
                'word_count': len(fallback_content.split()),
                'estimated_read_time': max(1, len(fallback_content.split()) // 225),
                'includes_examples': True,
                'includes_exercises': False,
                'includes_code_snippets': False,
                'difficulty_assessed': difficulty,
                'quality_indicators': ['Basic structure', 'Fallback content'],
                'is_fallback': True,
                'actual_word_count': len(fallback_content.split()),
                'actual_read_time': max(1, len(fallback_content.split()) // 225),
                'content_quality_score': 0.3
            }
        }

    def save_document_resource(self, node_id: str, document_data: Dict, learning_context: Dict) -> bool:
        """Save the generated document to the database"""
        try:
            if not self.supabase:
                logger.error("Supabase client not available")
                return False
            
            # Extract document information
            title = document_data.get('title', 'Learning Document')
            content = document_data.get('markdown_content', '')
            summary = document_data.get('summary', '')
            metadata = document_data.get('metadata', {})
            sections = document_data.get('sections', [])
            
            # Prepare document record
            document_record = {
                'node_id': node_id,
                'document_title': title,
                'document_content': content,
                'document_summary': summary,
                'estimated_read_time': metadata.get('actual_read_time', metadata.get('estimated_read_time', 15)),
                'scope': learning_context.get('scope'),
                'description': learning_context.get('description'),
                'learning_objectives': learning_context.get('learning_objectives', []),
                'key_concepts': learning_context.get('key_concepts', []),
                'prerequisites': learning_context.get('prerequisites', []),
                'content_context': learning_context.get('content_context', ''),
                'difficulty_level': learning_context.get('difficulty_level', 'intermediate'),
                'sections': sections,
                'word_count': metadata.get('actual_word_count', 0),
                'generated_by': 'document_generator_agent',
                'generation_prompt': f"Generated for skill: {learning_context.get('skill_name')}",
                'content_quality_score': metadata.get('content_quality_score', 0.5),
                'includes_examples': metadata.get('includes_examples', False),
                'includes_exercises': metadata.get('includes_exercises', False),
                'includes_code_snippets': metadata.get('includes_code_snippets', False),
                'language': 'en'
            }
            
            # Insert into database
            result = self.supabase.table('path_resource_document').insert(document_record).execute()
            
            if result.data:
                logger.info(f"Document saved successfully for node {node_id}")
                return True
            else:
                logger.error(f"Failed to save document for node {node_id}")
                return False
                
        except Exception as e:
            logger.error(f"Error saving document: {str(e)}")
            return False

    def get_node_context(self, node_id: str) -> Optional[Dict]:
        """Get learning context for a specific node"""
        try:
            if not self.supabase:
                logger.error("Supabase client not available")
                return None
            
            # Get node details with path metadata
            result = self.supabase.table('learning_path_nodes').select('''
                id, scope, description, node_type, estimated_duration_minutes,
                learning_objectives, key_concepts, prerequisites, content_context,
                difficulty_level,
                learning_path_metadata!inner(skill_name, skill_type, gap_percentage)
            ''').eq('id', node_id).execute()
            
            if not result.data:
                logger.error(f"Node {node_id} not found")
                return None
            
            node_data = result.data[0]
            metadata = node_data['learning_path_metadata']
            
            return {
                'node_id': node_id,
                'scope': node_data['scope'],
                'description': node_data['description'],
                'node_type': node_data['node_type'],
                'estimated_duration_minutes': node_data['estimated_duration_minutes'],
                'learning_objectives': node_data['learning_objectives'] or [],
                'key_concepts': node_data['key_concepts'] or [],
                'prerequisites': node_data['prerequisites'] or [],
                'content_context': node_data['content_context'] or {},
                'difficulty_level': node_data['difficulty_level'],
                'skill_name': metadata['skill_name'],
                'skill_type': metadata['skill_type'],
                'gap_percentage': metadata['gap_percentage']
            }
            
        except Exception as e:
            logger.error(f"Error getting node context: {str(e)}")
            return None

    def process_document_node(self, node_id: str) -> Dict:
        """
        Process a document node - generate and save document content.
        
        Args:
            node_id: The ID of the learning path node
            
        Returns:
            Dict with status and result information
        """
        try:
            logger.info(f"Processing document node: {node_id}")
            
            # Get node context
            learning_context = self.get_node_context(node_id)
            if not learning_context:
                return {
                    'success': False,
                    'error': 'Node not found or invalid',
                    'node_id': node_id
                }
            
            # Check if node is actually a document node
            if learning_context.get('node_type') != 'document':
                return {
                    'success': False,
                    'error': f"Node type is {learning_context.get('node_type')}, not document",
                    'node_id': node_id
                }
            
            # Generate document
            document_data = self.generate_document_for_learning_context(learning_context)
            if not document_data:
                return {
                    'success': False,
                    'error': 'Document generation failed',
                    'node_id': node_id
                }
            
            # Save to database
            if self.save_document_resource(node_id, document_data, learning_context):
                return {
                    'success': True,
                    'node_id': node_id,
                    'document': {
                        'title': document_data.get('title'),
                        'word_count': document_data.get('metadata', {}).get('actual_word_count', 0),
                        'estimated_read_time': document_data.get('metadata', {}).get('actual_read_time', 0),
                        'quality_score': document_data.get('metadata', {}).get('content_quality_score', 0.5),
                        'includes_examples': document_data.get('metadata', {}).get('includes_examples', False),
                        'includes_code': document_data.get('metadata', {}).get('includes_code_snippets', False)
                    }
                }
            else:
                return {
                    'success': False,
                    'error': 'Failed to save document to database',
                    'node_id': node_id
                }
                
        except Exception as e:
            logger.error(f"Error processing document node {node_id}: {str(e)}")
            return {
                'success': False,
                'error': str(e),
                'node_id': node_id
            }


def generate_document_for_node(node_id: str) -> Dict:
    """
    Convenience function to generate document for a specific node.
    
    Args:
        node_id: The ID of the learning path node
        
    Returns:
        Dict with generation result
    """
    try:
        agent = DocumentGeneratorAgent()
        return agent.process_document_node(node_id)
    except Exception as e:
        logger.error(f"Error in generate_document_for_node: {str(e)}")
        return {
            'success': False,
            'error': str(e),
            'node_id': node_id
        } 
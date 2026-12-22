"""
Audio Generator Agent

Uses CrewAI framework to generate high-quality audio scripts for learning content.
Implements traditional CrewAI patterns without requiring config files.
"""

import os
import json
import logging
from typing import Dict, List, Any, Optional
from datetime import datetime
from dotenv import load_dotenv

from crewai import Agent, Task, Crew, Process
from crewai_tools import SerperDevTool

# Import LiteLLM utilities
from ..utils.llm_utils import create_optimized_chat_llm, disable_token_callbacks

load_dotenv()
logger = logging.getLogger(__name__)





class AudioGeneratorAgent:
    """Main interface for audio content generation using CrewAI"""
    
    def __init__(self):
        """Initialize the audio generator agent"""
        # Disable token callbacks before initialization
        disable_token_callbacks()
        logger.info("AudioGeneratorAgent initialized with CrewAI framework")
    
    def create_script_writer_agent(self) -> Agent:
        """Create audio script writing specialist agent"""
        return Agent(
            role="Audio Learning Content Script Writer",
            goal="Create engaging, educational audio scripts that effectively teach complex concepts through clear narration",
            backstory="""You are an expert instructional designer and scriptwriter specializing in audio learning content. 
            You have years of experience creating educational podcasts, audiobooks, and e-learning narrations. 
            You understand how to structure information for audio consumption, using techniques like:
            - Clear introductions and summaries
            - Logical progression of concepts
            - Verbal signposting and transitions
            - Appropriate pacing for comprehension
            - Engaging storytelling elements
            You excel at making complex technical topics accessible through audio.""",
            verbose=False,  # Disable verbose to reduce callback usage
            memory=False,   # Disable memory to avoid token counting
            allow_delegation=False,
            max_execution_time=300,  # 5 minutes max
            step_callback=None,  # Disable step callbacks
            task_callback=None,  # Disable task callbacks
            llm=create_optimized_chat_llm("gpt-4.1-nano-2025-04-14", temperature=0.3)
        )
    
    def create_content_reviewer_agent(self) -> Agent:
        """Create content quality and accuracy reviewer agent"""
        return Agent(
            role="Educational Content Quality Reviewer",
            goal="Ensure audio scripts are accurate, pedagogically sound, and optimized for learning",
            backstory="""You are a seasoned educational content reviewer with expertise in learning science and 
            instructional design. You specialize in reviewing audio learning materials for:
            - Technical accuracy and up-to-date information
            - Appropriate cognitive load and pacing
            - Clear learning objective alignment
            - Effective use of examples and analogies
            - Proper pronunciation guidance for technical terms
            You have a keen eye for detail and ensure all content meets high educational standards.""",
            verbose=False,  # Disable verbose to reduce callback usage
            memory=False,   # Disable memory to avoid token counting
            allow_delegation=False,
            max_execution_time=180,  # 3 minutes max
            step_callback=None,  # Disable step callbacks
            task_callback=None,  # Disable task callbacks
            llm=create_optimized_chat_llm("gpt-4.1-nano-2025-04-14", temperature=0.3)
        )
    
    def create_script_writing_task(self, agent: Agent) -> Task:
        """Create task for writing the initial audio script"""
        return Task(
            description="""Create a comprehensive audio script for learning content based on the provided context.

            **Context Information:**
            - Node Scope: {node_scope}
            - Description: {node_description}
            - Learning Objectives: {learning_objectives}
            - Key Concepts: {key_concepts}
            - Difficulty Level: {difficulty_level}
            - Estimated Duration: {estimated_duration} minutes
            - Skill Context: {skill_context}
            - Learner Profile: {learner_profile}

            **Script Requirements:**
            1. **Structure**: Create a well-organized script with clear sections:
               - Introduction (hook and overview)
               - Main content (divided into logical segments)
               - Examples and practical applications
               - Summary and key takeaways
               - Next steps or further learning suggestions

            2. **Audio-Specific Formatting**:
               - Write for spoken delivery, not reading
               - Include natural pauses and transitions
               - Use conversational but professional tone
               - Add pronunciation guides for technical terms
               - Include timing suggestions for pacing

            3. **Educational Effectiveness**:
               - Address all learning objectives clearly
               - Cover all key concepts with sufficient depth
               - Provide relevant examples and analogies
               - Include reflection questions or checkpoints
               - Maintain appropriate difficulty level

            4. **Technical Considerations**:
               - Optimize for {estimated_duration}-minute duration
               - Consider learner's profile and preferences
               - Ensure content flows logically for audio consumption
               - Include verbal signposting ("First, let's explore..." "Now that we've covered...")

            **Output Format:**
            Provide a complete script ready for text-to-speech conversion, including:
            - Clear section headings
            - Pronunciation guides where needed
            - Timing suggestions
            - Natural speech patterns""",
            expected_output="""A complete, ready-to-record audio script formatted as follows:

            # Audio Script: [Title]

            ## Introduction (0:00 - 1:30)
            [Engaging opening content...]

            ## Section 1: [Topic] (1:30 - 4:00)
            [Main content with examples...]

            ## Section 2: [Topic] (4:00 - 6:30)
            [Continued content...]

            ## Summary and Conclusion (6:30 - 8:00)
            [Key takeaways and next steps...]

            **Technical Notes:**
            - Total estimated duration: X minutes
            - Key pronunciation guides: [list]
            - Suggested pause points: [timestamps]""",
            agent=agent
        )
    
    def create_review_task(self, agent: Agent, context_task: Task) -> Task:
        """Create task for reviewing and refining the audio script"""
        return Task(
            description="""Review the audio script for quality, accuracy, and educational effectiveness.

            **Review Criteria:**
            1. **Content Accuracy**: Verify all technical information is correct and current
            2. **Learning Alignment**: Ensure all learning objectives are addressed
            3. **Audio Optimization**: Check script is optimized for spoken delivery
            4. **Pacing and Flow**: Verify appropriate pacing for the target duration
            5. **Engagement**: Assess if content will maintain listener interest
            6. **Accessibility**: Ensure content is appropriate for the difficulty level

            **Specific Checks:**
            - Are all key concepts covered adequately?
            - Is the language appropriate for audio learning?
            - Are examples relevant and helpful?
            - Is the pacing suitable for comprehension?
            - Are technical terms explained clearly?
            - Does the structure support audio consumption?

            **Refinement Focus:**
            - Improve clarity and flow
            - Enhance examples and explanations
            - Optimize for audio delivery
            - Ensure educational effectiveness
            - Maintain engagement throughout""",
            expected_output="""A refined, high-quality audio script with:

            1. **Final Script**: The polished, ready-to-use audio script
            2. **Quality Assessment**: Brief assessment of script quality
            3. **Pronunciation Guide**: List of technical terms with pronunciation
            4. **Timing Breakdown**: Detailed section timing estimates
            5. **Learning Effectiveness**: Confirmation of objective coverage

            Format the final script clearly with section headers, timing estimates, and any special instructions for audio production.""",
            agent=agent,
            context=[context_task]
        )
    
    async def generate_audio_script(self, context: Dict[str, Any]) -> Dict[str, Any]:
        """
        Generate an audio script using the CrewAI crew
        
        Args:
            context: Dictionary containing generation context and parameters
            
        Returns:
            Dict containing the generated script and metadata
        """
        try:
            logger.info("Starting audio script generation with CrewAI crew")
            
            # Create agents
            script_writer = self.create_script_writer_agent()
            content_reviewer = self.create_content_reviewer_agent()
            
            # Prepare inputs for the crew
            crew_inputs = {
                'node_scope': context.get('node_scope', ''),
                'node_description': context.get('node_description', ''),
                'learning_objectives': self._format_list(context.get('learning_objectives', [])),
                'key_concepts': self._format_list(context.get('key_concepts', [])),
                'difficulty_level': context.get('difficulty_level', 'intermediate'),
                'estimated_duration': context.get('estimated_duration', 15),
                'skill_context': self._format_dict(context.get('skill_context', {})),
                'learner_profile': self._format_dict(context.get('learner_profile', {}))
            }
            
            # Create tasks
            script_task = self.create_script_writing_task(script_writer)
            review_task = self.create_review_task(content_reviewer, script_task)
            
            # Additional callback disabling before crew creation
            disable_token_callbacks()
            
            # Create and execute crew
            crew = Crew(
                agents=[script_writer, content_reviewer],
                tasks=[script_task, review_task],
                process=Process.sequential,
                verbose=False,  # Disable verbose to reduce callback usage
                memory=False,   # Disable memory to avoid token counting
                max_rpm=10,     # Limit RPM to avoid rate limiting
                step_callback=None,  # Disable step callbacks
                task_callback=None   # Disable task callbacks
            )
            
            # Execute the crew
            result = crew.kickoff(inputs=crew_inputs)
            
            # Process the result
            if result:
                script_content = str(result)
                
                # Extract metadata from the script
                metadata = self._extract_script_metadata(script_content)
                
                logger.info("Audio script generated successfully")
                return {
                    'status': 'success',
                    'script': script_content,
                    'metadata': metadata,
                    'generation_time': datetime.utcnow().isoformat(),
                    'crew_result': str(result)
                }
            else:
                logger.error("CrewAI execution failed or returned empty result")
                return {
                    'status': 'error',
                    'message': 'CrewAI execution failed or returned empty result'
                }
                
        except Exception as e:
            logger.error(f"Error in audio script generation: {str(e)}")
            return {
                'status': 'error',
                'message': f'Audio script generation failed: {str(e)}'
            }
    
    def _format_list(self, items: List[Any]) -> str:
        """Format a list for crew input"""
        if not items:
            return "None specified"
        return ", ".join(str(item) for item in items)
    
    def _format_dict(self, data: Dict[str, Any]) -> str:
        """Format a dictionary for crew input"""
        if not data:
            return "None specified"
        formatted_items = [f"{k}: {v}" for k, v in data.items()]
        return "; ".join(formatted_items)
    
    def _extract_script_metadata(self, script: str) -> Dict[str, Any]:
        """Extract metadata from the generated script"""
        try:
            metadata = {
                'word_count': len(script.split()),
                'estimated_duration_seconds': len(script.split()) * 0.5,  # ~0.5 seconds per word
                'section_count': script.count('#'),
                'has_pronunciation_guide': 'pronunciation' in script.lower(),
                'has_timing_info': any(time_marker in script for time_marker in ['0:', '1:', '2:', '3:', '4:', '5:']),
                'technical_terms_count': sum(1 for term in ['API', 'function', 'method', 'class', 'algorithm'] if term.lower() in script.lower())
            }
            
            # Extract sections if present
            sections = []
            lines = script.split('\n')
            for line in lines:
                if line.startswith('##') and not line.startswith('###'):
                    sections.append(line.replace('##', '').strip())
            metadata['sections'] = sections
            
            return metadata
            
        except Exception as e:
            logger.error(f"Error extracting script metadata: {str(e)}")
            return {'error': f'Metadata extraction failed: {str(e)}'}
    
    def get_generation_capabilities(self) -> Dict[str, Any]:
        """Get information about the agent's capabilities"""
        return {
            'framework': 'CrewAI',
            'agents': ['script_writer', 'content_reviewer'],
            'supported_formats': ['text', 'structured_script'],
            'max_duration_minutes': 30,
            'languages': ['en-US'],
            'quality_features': [
                'Educational content review',
                'Audio-optimized formatting',
                'Pronunciation guidance',
                'Timing estimates',
                'Learning objective alignment'
            ]
        }

    # Legacy methods for backward compatibility
    def create_educational_audio_scriptwriter(self) -> Agent:
        """Legacy method - redirects to new method"""
        return self.create_script_writer_agent()
    
    def process_audio_node(self, node_id: str) -> Dict[str, Any]:
        """Legacy method for backward compatibility"""
        logger.warning("Legacy method process_audio_node called - this should be updated to use generate_audio_script")
        return {
            'status': 'error',
            'message': 'Legacy method - please use generate_audio_script instead'
        } 
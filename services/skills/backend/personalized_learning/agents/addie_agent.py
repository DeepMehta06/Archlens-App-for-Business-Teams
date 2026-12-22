"""
ADDIE Agent for Learning Path Metadata Generation

This agent uses the ADDIE (Analyze, Design, Develop, Implement, Evaluate) methodology
to create comprehensive learning path metadata based on skill gaps and learner profiles.
"""

from crewai import Agent, Task, Crew
import json
import logging
from typing import Dict, List, Any
import os
from dotenv import load_dotenv

# Import LiteLLM utilities instead of direct langchain_openai
from ..utils.llm_utils import create_optimized_chat_llm, get_token_count, validate_prompt_length

load_dotenv()
logger = logging.getLogger(__name__)


def disable_token_callbacks():
    """
    Comprehensive approach to disable LangChain token counting callbacks
    that cause tiktoken warnings with newer models
    """
    try:
        # Set environment variables to disable various callback systems
        os.environ['LANGCHAIN_CALLBACKS_MANAGER'] = 'false'
        os.environ['LANGCHAIN_TRACING_V2'] = 'false'
        os.environ['LANGCHAIN_TRACING'] = 'false'
        os.environ['LANGSMITH_TRACING'] = 'false'
        
        # Disable specific token-related callbacks
        import warnings
        from langchain_core.callbacks.manager import CallbackManagerForLLMRun
        
        # Filter out tiktoken-related warnings
        warnings.filterwarnings("ignore", message=".*Could not automatically map.*to a tokeniser.*")
        warnings.filterwarnings("ignore", category=UserWarning, module=".*tiktoken.*")
        
        # Try to patch the TokenCalcHandler if available
        try:
            from langchain_community.callbacks.openai_info import OpenAICallbackHandler
            from langchain_core.callbacks.base import BaseCallbackHandler
            
            # Create a dummy handler that doesn't do token counting
            class NoTokenHandler(BaseCallbackHandler):
                def on_llm_start(self, *args, **kwargs):
                    pass
                def on_llm_end(self, *args, **kwargs):
                    pass
                def on_llm_error(self, *args, **kwargs):
                    pass
            
            # Store reference for potential use
            _no_token_handler = NoTokenHandler()
            
        except ImportError:
            # If imports fail, just continue
            pass
            
        logger.info("Token counting callbacks disabled to prevent tiktoken warnings")
        
    except Exception as e:
        logger.warning(f"Could not fully disable token callbacks: {str(e)}")


class ADDIEAgent:
    """ADDIE-based learning path designer agent"""
    
    def __init__(self):
        """Initialize the ADDIE agent with LiteLLM-optimized configuration"""
        # Disable token callbacks first
        disable_token_callbacks()
        
        # Use LiteLLM optimized chat LLM
        self.llm = create_optimized_chat_llm()
        logger.info("ADDIE Agent initialized with LiteLLM configuration")
    
    def create_agent(self) -> Agent:
        """Create the ADDIE learning path designer agent"""
        return Agent(
            role="ADDIE Learning Path Designer",
            goal="Design comprehensive learning paths using ADDIE methodology to address specific skill gaps",
            backstory="""You are an expert instructional designer specializing in the ADDIE methodology 
            (Analyze, Design, Develop, Implement, Evaluate). You excel at creating structured learning 
            experiences that systematically address skill gaps through well-sequenced content and activities.
            
            Your expertise includes:
            - Analyzing learner needs and skill gaps
            - Designing progressive learning sequences
            - Selecting appropriate content types and formats
            - Defining clear learning objectives and success criteria
            - Considering learner preferences and cognitive load""",
            verbose=True,
            allow_delegation=False,
            llm=self.llm
        )
        
    def create_metadata_task(self, skill_gap_data: Dict, learner_profile: Dict) -> Task:
        """Create the metadata generation task"""
        
        # Build context from skill gap data
        skill_context = self._build_skill_context(skill_gap_data)
        learner_context = self._build_learner_context(learner_profile)
        
        # Create comprehensive prompt
        prompt = self._create_addie_prompt(skill_context, learner_context)
        
        # Validate prompt length using LiteLLM
        validation = validate_prompt_length(prompt)
        if not validation['fits_within_limits']:
            logger.warning(f"Prompt is {validation['utilization_percentage']:.1f}% of token limit")
            # Truncate if needed
            prompt = self._truncate_prompt_if_needed(prompt, validation)
        
        return Task(
            description=prompt,
            expected_output="""A comprehensive JSON response with the following structure:
            {
                "analysis": {
                    "skill_complexity": "beginner|intermediate|advanced",
                    "estimated_total_hours": <number>,
                    "learning_difficulty": "low|medium|high",
                    "key_challenges": ["challenge1", "challenge2"],
                    "success_factors": ["factor1", "factor2"]
                },
                "design": {
                    "node_count": <number>,
                    "progression_strategy": "description of how nodes build upon each other",
                    "content_strategy": "rationale for content type selection"
                },
                "learning_objectives": ["objective1", "objective2"],
                "success_criteria": ["criteria1", "criteria2"],
                "prerequisites": ["prerequisite1", "prerequisite2"],
                "nodes": [
                    {
                        "node_number": <number>,
                        "node_type": "video|document|article|audio",
                        "scope": "brief scope description",
                        "description": "detailed description",
                        "gap_reduction_percentage": <number>,
                        "estimated_duration_minutes": <number>,
                        "learning_objectives": ["objective1", "objective2"],
                        "key_concepts": ["concept1", "concept2"],
                        "prerequisites": ["prerequisite1"],
                        "difficulty_level": "beginner|intermediate|advanced"
                    }
                ]
            }""",
            agent=self.create_agent()
        )
    
    def generate_metadata(self, skill_gap_data: Dict, learner_profile: Dict) -> Dict[str, Any]:
        """Generate learning path metadata using ADDIE methodology"""
        try:
            logger.info(f"Starting ADDIE analysis for skill: {skill_gap_data.get('skill_name', 'Unknown')}")
            
            # Create task
            task = self.create_metadata_task(skill_gap_data, learner_profile)
            
            # Additional callback disabling before crew creation
            disable_token_callbacks()
            
            # Create crew with comprehensive callback disabling
            crew = Crew(
                agents=[self.create_agent()],
                tasks=[task],
                verbose=False,  # Disable verbose to reduce callback usage
                memory=False,   # Disable memory to avoid token counting
                max_rpm=10,     # Limit RPM to avoid rate limiting
                step_callback=None,  # Disable step callbacks
                task_callback=None   # Disable task callbacks
                # Note: Removed usage_metrics and embedder params as they cause validation errors
            )
            
            # Execute the crew
            result = crew.kickoff()
            
            # Parse the result
            if isinstance(result, str):
                try:
                    parsed_result = json.loads(result)
                except json.JSONDecodeError as e:
                    logger.error(f"Failed to parse JSON result: {str(e)}")
                    logger.error(f"Raw result: {result}")
                    raise ValueError(f"Invalid JSON response from ADDIE agent: {str(e)}")
            else:
                parsed_result = result
            
            # Validate and clean the result
            validated_result = self._validate_and_clean_result(parsed_result)
            
            logger.info(f"ADDIE analysis completed for skill: {skill_gap_data.get('skill_name', 'Unknown')}")
            return validated_result
            
        except Exception as e:
            logger.error(f"Error in ADDIE metadata generation: {str(e)}")
            raise
    
    def _build_skill_context(self, skill_gap_data: Dict) -> str:
        """Build skill context from gap data"""
        skill_name = skill_gap_data.get('skill_name', 'Unknown Skill')
        current_level = skill_gap_data.get('current_level', 0)
        target_level = skill_gap_data.get('target_level', 5)
        gap_size = target_level - current_level
        category = skill_gap_data.get('category', 'General')
        
        context = f"""
        SKILL INFORMATION:
        - Skill Name: {skill_name}
        - Category: {category}
        - Current Level: {current_level}/10
        - Target Level: {target_level}/10
        - Gap Size: {gap_size} levels
        - Priority: {skill_gap_data.get('priority', 'medium')}
        """
        
        if skill_gap_data.get('description'):
            context += f"\n- Description: {skill_gap_data['description']}"
        
        if skill_gap_data.get('context'):
            context += f"\n- Context: {skill_gap_data['context']}"
        
        return context.strip()
    
    def _build_learner_context(self, learner_profile: Dict) -> str:
        """Build learner context from profile data"""
        learning_style = learner_profile.get('learning_style', 'visual')
        content_preferences = learner_profile.get('content_preferences', ['video', 'document'])
        cognitive_load = learner_profile.get('cognitive_load_preference', 'medium')
        
        context = f"""
        LEARNER PROFILE:
        - Primary Learning Style: {learning_style}
        - Content Preferences: {', '.join(content_preferences)}
        - Cognitive Load Preference: {cognitive_load}
        - Experience Level: {learner_profile.get('experience_level', 'intermediate')}
        """
        
        if learner_profile.get('time_availability'):
            context += f"\n- Time Availability: {learner_profile['time_availability']} minutes per session"
        
        if learner_profile.get('industry_context'):
            context += f"\n- Industry Context: {learner_profile['industry_context']}"
        
        return context.strip()
    
    def _create_addie_prompt(self, skill_context: str, learner_context: str) -> str:
        """Create the comprehensive ADDIE prompt"""
        return f"""
        As an expert instructional designer using the ADDIE methodology, create a comprehensive learning path 
        to address the identified skill gap. Follow the ADDIE process:

        {skill_context}

        {learner_context}

        ADDIE ANALYSIS REQUIREMENTS:

        1. ANALYZE:
        - Assess the skill complexity and learning difficulty
        - Estimate total learning time needed
        - Identify key challenges learners might face
        - Determine success factors for this learning path

        2. DESIGN:
        - Design 3-5 learning nodes that progressively build the skill
        - Select appropriate content types based on learner preferences
        - Ensure logical progression from basic to advanced concepts
        - Consider cognitive load and time constraints

        3. DEVELOP (Content Strategy):
        - Choose content types that align with learning style and preferences
        - Ensure each node has clear learning objectives
        - Define key concepts and prerequisites for each node
        - Estimate realistic time durations

        4. IMPLEMENT (Sequencing):
        - Structure nodes in logical learning sequence
        - Ensure each node builds upon previous learning
        - Define clear prerequisites and dependencies

        5. EVALUATE (Success Criteria):
        - Define measurable learning objectives
        - Establish success criteria for skill development
        - Consider assessment and feedback mechanisms

        CONTENT TYPE GUIDELINES:
        - Video: Best for demonstrations, explanations, and visual learning
        - Document: Best for reference materials, detailed procedures, and structured information
        - Article: Best for conceptual learning, case studies, and theoretical content
        - Audio: Best for discussions, interviews, and auditory learning

        Provide your response as a well-structured JSON object following the exact format specified.
        Ensure all estimated times are realistic and all content aligns with the learner's preferences.
        """
    
    def _truncate_prompt_if_needed(self, prompt: str, validation: Dict) -> str:
        """Truncate prompt if it exceeds token limits"""
        if validation['fits_within_limits']:
            return prompt
        
        # Simple truncation strategy - keep the essential parts
        lines = prompt.split('\n')
        essential_lines = []
        
        for line in lines:
            if any(keyword in line.lower() for keyword in ['skill information:', 'learner profile:', 'addie analysis']):
                essential_lines.append(line)
            elif len('\n'.join(essential_lines)) < len(prompt) * 0.8:
                essential_lines.append(line)
        
        truncated = '\n'.join(essential_lines)
        truncated += "\n\n[Prompt truncated to fit token limits - focus on core requirements]"
        
        return truncated
    
    def _validate_and_clean_result(self, result: Dict) -> Dict:
        """Validate and clean the ADDIE result"""
        try:
            # Ensure required top-level keys exist
            required_keys = ['analysis', 'design', 'learning_objectives', 'success_criteria', 'prerequisites', 'nodes']
            for key in required_keys:
                if key not in result:
                    result[key] = {} if key in ['analysis', 'design'] else []
            
            # Validate analysis section
            analysis = result.get('analysis', {})
            if 'estimated_total_hours' in analysis:
                # Ensure it's a number, not a string
                try:
                    if isinstance(analysis['estimated_total_hours'], str):
                        analysis['estimated_total_hours'] = float(analysis['estimated_total_hours'])
                except (ValueError, TypeError):
                    analysis['estimated_total_hours'] = 4.0  # Default fallback
            
            # Validate nodes
            nodes = result.get('nodes', [])
            for node in nodes:
                # Ensure required node fields
                node_defaults = {
                    'node_number': 1,
                    'node_type': 'document',
                    'scope': 'Learning Content',
                    'description': 'Learning content description',
                    'gap_reduction_percentage': 25,
                    'estimated_duration_minutes': 30,
                    'learning_objectives': [],
                    'key_concepts': [],
                    'prerequisites': [],
                    'difficulty_level': 'intermediate'
                }
                
                for key, default_value in node_defaults.items():
                    if key not in node:
                        node[key] = default_value
            
            return result
            
        except Exception as e:
            logger.error(f"Error validating ADDIE result: {str(e)}")
            # Return a minimal valid structure
        return {
            'analysis': {
                'skill_complexity': 'intermediate',
                    'estimated_total_hours': 4.0,
                'learning_difficulty': 'medium',
                    'key_challenges': ['Skill development requires practice'],
                    'success_factors': ['Consistent practice and application']
            },
            'design': {
                    'node_count': 1,
                    'progression_strategy': 'Progressive skill building',
                    'content_strategy': 'Structured learning approach'
            },
                'learning_objectives': ['Develop the target skill'],
                'success_criteria': ['Demonstrate skill proficiency'],
                'prerequisites': ['Basic foundational knowledge'],
                'nodes': [{
                    'node_number': 1,
                    'node_type': 'document',
                    'scope': 'Skill Development',
                    'description': 'Comprehensive skill development content',
                    'gap_reduction_percentage': 100,
                    'estimated_duration_minutes': 60,
                    'learning_objectives': ['Master the skill'],
                    'key_concepts': ['Core concepts'],
            'prerequisites': [],
                    'difficulty_level': 'intermediate'
                }]
        } 
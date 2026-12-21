"""
Quick test for Audio Generator Agent - Script generation only

This command tests just the script generation part of the audio pipeline
without running the full audio synthesis to save time during development.
"""

import os
import json
from django.core.management.base import BaseCommand
from personalized_learning.agents.audio_generator_agent import AudioGeneratorAgent


class Command(BaseCommand):
    help = 'Quick test of Audio Generator Agent script generation'

    def add_arguments(self, parser):
        parser.add_argument(
            '--skill-type',
            type=str,
            choices=['technical_skills', 'soft_skills', 'domain_knowledge', 'sop'],
            default='technical_skills',
            help='Type of skill to test'
        )

    def handle(self, *args, **options):
        """Execute the quick test"""
        self.stdout.write(
            self.style.SUCCESS('\n=== Quick Audio Generator Test ===')
        )
        
        try:
            # Create sample learning context
            learning_context = self.create_sample_context(options['skill_type'])
            
            # Initialize the agent
            self.stdout.write("Initializing Audio Generator Agent...")
            agent = AudioGeneratorAgent()
            
            # Test Dia connection
            if agent.dia_client:
                self.stdout.write(self.style.SUCCESS("✓ Dia client connected"))
            else:
                self.stdout.write(self.style.WARNING("⚠ Dia client not available"))
            
            # Test Supabase connection
            if agent.supabase:
                self.stdout.write(self.style.SUCCESS("✓ Supabase client connected"))
            else:
                self.stdout.write(self.style.WARNING("⚠ Supabase client not available"))
            
            # Test script generation only
            self.stdout.write("Generating script using CrewAI...")
            
            # Create the script writer agent
            scriptwriter = agent.create_educational_audio_scriptwriter()
            script_task = agent.create_audio_script_generation_task(scriptwriter, learning_context)
            
            # Execute just the script generation
            from crewai import Crew
            crew = Crew(
                agents=[scriptwriter],
                tasks=[script_task],
                verbose=False  # Reduce output for quick test
            )
            
            result = crew.kickoff()
            
            # Parse the result
            script_data = agent._parse_script_generation_result(str(result), learning_context)
            
            if script_data:
                self.stdout.write(self.style.SUCCESS("✓ Script generation successful!"))
                
                # Display results
                self.stdout.write(f"\nScript Details:")
                self.stdout.write(f"Title: {script_data.get('title', 'N/A')}")
                self.stdout.write(f"Summary: {script_data.get('summary', 'N/A')}")
                self.stdout.write(f"Word Count: {script_data.get('metadata', {}).get('total_word_count', 'N/A')}")
                self.stdout.write(f"Quality Score: {script_data.get('content_quality_score', 'N/A')}")
                
                # Show first 150 characters of script
                script_content = script_data.get('script_content', '')
                if script_content:
                    self.stdout.write(f"\nScript Preview:")
                    self.stdout.write(f"{script_content[:150]}...")
                
                # Test audio generation connection (without actually generating)
                if agent.dia_client:
                    self.stdout.write(self.style.SUCCESS("✓ Ready for audio synthesis"))
                else:
                    self.stdout.write(self.style.WARNING("⚠ Audio synthesis not available"))
                    
            else:
                self.stdout.write(self.style.ERROR("✗ Script generation failed"))
                
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"✗ Test failed: {str(e)}"))

    def create_sample_context(self, skill_type: str) -> dict:
        """Create a sample learning context for testing"""
        
        contexts = {
            'technical_skills': {
                'skill_name': 'Git Branching Strategies',
                'skill_type': 'technical_skills',
                'scope': 'Learn effective Git branching strategies for team collaboration',
                'description': 'Master Git Flow, feature branching, and merge strategies',
                'learning_objectives': [
                    'Understand Git Flow workflow',
                    'Create and manage feature branches',
                    'Resolve merge conflicts effectively'
                ],
                'key_concepts': [
                    'Git Flow model',
                    'Feature branches',
                    'Merge strategies',
                    'Conflict resolution'
                ],
                'prerequisites': [
                    'Basic Git commands',
                    'Version control concepts'
                ],
                'difficulty_level': 'intermediate',
                'estimated_duration_minutes': 2,
                'content_context': {
                    'industry': 'software_development',
                    'team_size': 'medium'
                }
            },
            'soft_skills': {
                'skill_name': 'Active Listening',
                'skill_type': 'soft_skills',
                'scope': 'Develop active listening skills for better team communication',
                'description': 'Learn techniques for effective listening and engagement',
                'learning_objectives': [
                    'Practice active listening techniques',
                    'Improve communication effectiveness',
                    'Build stronger team relationships'
                ],
                'key_concepts': [
                    'Active listening principles',
                    'Nonverbal communication',
                    'Empathetic responses',
                    'Feedback techniques'
                ],
                'prerequisites': [
                    'Basic communication skills',
                    'Team interaction experience'
                ],
                'difficulty_level': 'beginner',
                'estimated_duration_minutes': 2,
                'content_context': {
                    'workplace_type': 'collaborative',
                    'team_dynamics': 'diverse'
                }
            }
        }
        
        return contexts.get(skill_type, contexts['technical_skills']) 
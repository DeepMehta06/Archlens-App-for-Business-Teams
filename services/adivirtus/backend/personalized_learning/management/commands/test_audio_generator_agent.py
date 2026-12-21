"""
Django management command to test the Audio Generator Agent

This command tests the complete audio generation pipeline including:
- CrewAI script generation
- Dia audio synthesis
- Database storage
- Metadata handling
"""

import os
import json
from django.core.management.base import BaseCommand
from personalized_learning.agents.audio_generator_agent import AudioGeneratorAgent
from personalized_learning.services.audio_generation_service import AudioGenerationService


class Command(BaseCommand):
    help = 'Test the Audio Generator Agent with sample learning contexts'

    def add_arguments(self, parser):
        parser.add_argument(
            '--test-type',
            type=str,
            choices=['agent', 'service', 'both'],
            default='both',
            help='Type of test to run'
        )
        parser.add_argument(
            '--skill-type',
            type=str,
            choices=['technical_skills', 'soft_skills', 'domain_knowledge', 'sop'],
            default='technical_skills',
            help='Type of skill to test'
        )
        parser.add_argument(
            '--duration',
            type=int,
            default=3,
            help='Estimated duration in minutes'
        )
        parser.add_argument(
            '--verbose',
            action='store_true',
            help='Enable verbose output'
        )
        parser.add_argument(
            '--node-id',
            type=str,
            help='Specific node ID to test (for service testing)'
        )

    def handle(self, *args, **options):
        """Execute the test command"""
        self.verbosity = 2 if options['verbose'] else 1
        
        if options['test_type'] in ['agent', 'both']:
            self.test_audio_generator_agent(options)
            
        if options['test_type'] in ['service', 'both']:
            self.test_audio_generation_service(options)

    def test_audio_generator_agent(self, options):
        """Test the AudioGeneratorAgent directly"""
        self.stdout.write(
            self.style.SUCCESS('\n=== Testing Audio Generator Agent ===')
        )
        
        try:
            # Create sample learning context
            learning_context = self.create_sample_learning_context(
                options['skill_type'],
                options['duration']
            )
            
            if self.verbosity >= 2:
                self.stdout.write("Learning Context:")
                self.stdout.write(json.dumps(learning_context, indent=2))
            
            # Initialize the agent
            self.stdout.write("Initializing Audio Generator Agent...")
            agent = AudioGeneratorAgent()
            
            # Test Dia connection
            if agent.dia_client:
                self.stdout.write(self.style.SUCCESS("✓ Dia client initialized successfully"))
            else:
                self.stdout.write(self.style.ERROR("✗ Dia client initialization failed"))
                return
            
            # Generate audio
            self.stdout.write("Generating audio content...")
            result = agent.generate_audio_for_learning_context(learning_context)
            
            if result and result.get("success"):
                self.stdout.write(self.style.SUCCESS("✓ Audio generation successful!"))
                
                # Display results
                audio_data = result
                self.stdout.write(f"\nGenerated Audio Details:")
                self.stdout.write(f"Title: {audio_data.get('title', 'N/A')}")
                self.stdout.write(f"Summary: {audio_data.get('summary', 'N/A')}")
                self.stdout.write(f"Word Count: {audio_data.get('metadata', {}).get('total_word_count', 'N/A')}")
                self.stdout.write(f"Estimated Duration: {audio_data.get('metadata', {}).get('estimated_duration_minutes', 'N/A')} minutes")
                self.stdout.write(f"Quality Score: {audio_data.get('content_quality_score', 'N/A')}")
                
                if audio_data.get('audio_file_path'):
                    file_path = audio_data['audio_file_path']
                    if os.path.exists(file_path):
                        file_size_kb = round(os.path.getsize(file_path) / 1024, 1)
                        self.stdout.write(f"Audio File: {file_path}")
                        self.stdout.write(f"File Size: {file_size_kb} KB")
                    else:
                        self.stdout.write(self.style.WARNING(f"Audio file not found: {file_path}"))
                
                if self.verbosity >= 2 and audio_data.get('script_content'):
                    self.stdout.write(f"\nGenerated Script (first 200 chars):")
                    self.stdout.write(audio_data['script_content'][:200] + "...")
                    
            else:
                error_msg = result.get("error", "Unknown error") if result else "No result returned"
                self.stdout.write(self.style.ERROR(f"✗ Audio generation failed: {error_msg}"))
                
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"✗ Agent test failed: {str(e)}"))

    def test_audio_generation_service(self, options):
        """Test the AudioGenerationService"""
        self.stdout.write(
            self.style.SUCCESS('\n=== Testing Audio Generation Service ===')
        )
        
        try:
            # Initialize the service
            self.stdout.write("Initializing Audio Generation Service...")
            service = AudioGenerationService()
            
            if service.supabase:
                self.stdout.write(self.style.SUCCESS("✓ Service initialized successfully"))
            else:
                self.stdout.write(self.style.ERROR("✗ Service initialization failed (no Supabase connection)"))
                return
            
            # Test with a specific node ID if provided
            if options.get('node_id'):
                node_id = options['node_id']
                
                # Get the actual user ID for this node
                try:
                    result = service.supabase.table('learning_path_nodes').select(
                        'learning_path_metadata!inner(user_id)'
                    ).eq('id', node_id).single().execute()
                    
                    if result.data:
                        user_id = result.data['learning_path_metadata']['user_id']
                        self.stdout.write(f"Using user ID: {user_id}")
                    else:
                        self.stdout.write(self.style.ERROR(f"✗ Could not find user for node {node_id}"))
                        return
                except Exception as e:
                    self.stdout.write(self.style.ERROR(f"✗ Error getting user for node: {str(e)}"))
                    return
                
                self.stdout.write(f"Testing with node ID: {node_id}")
                
                # Test getting node context
                context = service.audio_agent.get_node_context(node_id)
                if context:
                    self.stdout.write(self.style.SUCCESS("✓ Node context retrieved successfully"))
                    if self.verbosity >= 2:
                        self.stdout.write(f"Skill: {context.get('skill_name', 'N/A')}")
                        self.stdout.write(f"Type: {context.get('skill_type', 'N/A')}")
                        self.stdout.write(f"Scope: {context.get('scope', 'N/A')[:100]}...")
                else:
                    self.stdout.write(self.style.ERROR(f"✗ Could not retrieve context for node {node_id}"))
                    return
                
                # Test audio generation
                self.stdout.write("Generating audio for node...")
                result = service.generate_audio_for_node(node_id, user_id)
                
                if result.get("success"):
                    self.stdout.write(self.style.SUCCESS("✓ Service audio generation successful!"))
                    self.stdout.write(f"Message: {result.get('message', 'N/A')}")
                else:
                    self.stdout.write(self.style.ERROR(f"✗ Service audio generation failed: {result.get('error', 'Unknown error')}"))
            else:
                self.stdout.write(self.style.WARNING("No node ID provided. Use --node-id to test with a specific learning path node."))
                self.stdout.write("Service initialization test completed successfully.")
                
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"✗ Service test failed: {str(e)}"))

    def create_sample_learning_context(self, skill_type: str, duration: int) -> dict:
        """Create a sample learning context for testing"""
        
        contexts = {
            'technical_skills': {
                'skill_name': 'Advanced Git Workflows',
                'skill_type': 'technical_skills',
                'scope': 'Master advanced Git workflows including branching strategies, merge conflicts, and collaborative development practices',
                'description': 'This learning module covers advanced Git concepts that are essential for professional software development teams',
                'learning_objectives': [
                    'Understand and implement Git Flow branching strategy',
                    'Resolve complex merge conflicts effectively',
                    'Use interactive rebase for clean commit history',
                    'Implement proper code review workflows'
                ],
                'key_concepts': [
                    'Git Flow branching model',
                    'Interactive rebase',
                    'Merge vs rebase strategies',
                    'Conflict resolution techniques',
                    'Pull request workflows'
                ],
                'prerequisites': [
                    'Basic Git commands (add, commit, push, pull)',
                    'Understanding of version control concepts',
                    'Experience with collaborative development'
                ],
                'difficulty_level': 'advanced',
                'estimated_duration_minutes': duration,
                'content_context': {
                    'industry': 'software_development',
                    'team_size': 'medium',
                    'project_complexity': 'high'
                }
            },
            'soft_skills': {
                'skill_name': 'Effective Team Communication',
                'skill_type': 'soft_skills',
                'scope': 'Develop communication skills for effective teamwork, including active listening, giving feedback, and conflict resolution',
                'description': 'Essential communication skills for building strong team relationships and improving collaboration',
                'learning_objectives': [
                    'Practice active listening techniques',
                    'Give constructive feedback effectively',
                    'Navigate difficult conversations',
                    'Build trust through transparent communication'
                ],
                'key_concepts': [
                    'Active listening principles',
                    'Constructive feedback frameworks',
                    'Nonviolent communication',
                    'Emotional intelligence in teams',
                    'Conflict resolution strategies'
                ],
                'prerequisites': [
                    'Basic interpersonal skills',
                    'Willingness to receive feedback',
                    'Team work experience'
                ],
                'difficulty_level': 'intermediate',
                'estimated_duration_minutes': duration,
                'content_context': {
                    'workplace_type': 'collaborative',
                    'team_dynamics': 'diverse',
                    'communication_style': 'professional'
                }
            },
            'domain_knowledge': {
                'skill_name': 'Cloud Security Best Practices',
                'skill_type': 'domain_knowledge',
                'scope': 'Comprehensive understanding of cloud security principles, threat models, and implementation strategies',
                'description': 'Essential knowledge for securing cloud-based applications and infrastructure',
                'learning_objectives': [
                    'Identify common cloud security threats',
                    'Implement security controls and monitoring',
                    'Design secure cloud architectures',
                    'Establish incident response procedures'
                ],
                'key_concepts': [
                    'Shared responsibility model',
                    'Identity and access management',
                    'Data encryption strategies',
                    'Network security controls',
                    'Compliance frameworks'
                ],
                'prerequisites': [
                    'Basic cloud computing concepts',
                    'Understanding of network security',
                    'Familiarity with compliance requirements'
                ],
                'difficulty_level': 'advanced',
                'estimated_duration_minutes': duration,
                'content_context': {
                    'cloud_provider': 'multi_cloud',
                    'compliance_requirements': 'high',
                    'risk_tolerance': 'low'
                }
            },
            'sop': {
                'skill_name': 'Incident Response Procedures',
                'skill_type': 'sop',
                'scope': 'Step-by-step procedures for handling security incidents, from detection to resolution and post-incident review',
                'description': 'Standardized operating procedures for effective incident response and business continuity',
                'learning_objectives': [
                    'Execute incident detection procedures',
                    'Follow escalation protocols correctly',
                    'Document incidents thoroughly',
                    'Conduct post-incident reviews'
                ],
                'key_concepts': [
                    'Incident classification levels',
                    'Escalation decision trees',
                    'Communication protocols',
                    'Evidence preservation',
                    'Recovery procedures'
                ],
                'prerequisites': [
                    'Basic security awareness',
                    'Understanding of organizational structure',
                    'Familiarity with communication tools'
                ],
                'difficulty_level': 'intermediate',
                'estimated_duration_minutes': duration,
                'content_context': {
                    'organization_size': 'enterprise',
                    'incident_types': 'security_operational',
                    'regulatory_environment': 'strict'
                }
            }
        }
        
        return contexts.get(skill_type, contexts['technical_skills']) 
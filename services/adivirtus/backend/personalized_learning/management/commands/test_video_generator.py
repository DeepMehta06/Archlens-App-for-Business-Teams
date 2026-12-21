"""
Django management command to test the video generator agent
"""

import json
import os
from django.core.management.base import BaseCommand, CommandError
from personalized_learning.agents.video_generator_agent import VideoGeneratorAgent, generate_video_for_node
from personalized_learning.services.video_generation_service import VideoGenerationService

class Command(BaseCommand):
    help = 'Test the video generator agent with a sample learning node'

    def add_arguments(self, parser):
        parser.add_argument(
            '--node-id',
            type=str,
            help='Learning path node ID to test with'
        )
        parser.add_argument(
            '--search-query',
            type=str,
            help='Direct search query test (bypasses node processing)'
        )
        parser.add_argument(
            '--list-pending',
            action='store_true',
            help='List all pending video nodes'
        )
        parser.add_argument(
            '--user-id',
            type=str,
            help='User ID for filtering (optional)'
        )

    def handle(self, *args, **options):
        """Execute the command"""
        
        # Check environment variables
        self.check_environment()
        
        if options['list_pending']:
            self.list_pending_nodes(options.get('user_id'))
        elif options['search_query']:
            self.test_search_query(options['search_query'])
        elif options['node_id']:
            self.test_node_processing(options['node_id'], options.get('user_id'))
        else:
            self.print_help_and_examples()

    def check_environment(self):
        """Check if required environment variables are set"""
        required_vars = [
            'YOUTUBE_API_KEY',
            'OPENAI_API_KEY',
            'SUPABASE_URL',
            'SUPABASE_SERVICE_KEY'
        ]
        
        missing_vars = []
        for var in required_vars:
            if not os.getenv(var):
                missing_vars.append(var)
        
        if missing_vars:
            self.stdout.write(
                self.style.WARNING(
                    f"Missing environment variables: {', '.join(missing_vars)}"
                )
            )
            self.stdout.write("Some features may not work properly.")
        else:
            self.stdout.write(
                self.style.SUCCESS("✓ All required environment variables are set")
            )

    def test_search_query(self, query: str):
        """Test YouTube search with a direct query"""
        self.stdout.write(f"Testing YouTube search with query: '{query}'")
        
        try:
            agent = VideoGeneratorAgent()
            
            if not agent.youtube:
                self.stdout.write(
                    self.style.ERROR("YouTube API not available. Check your API key.")
                )
                return
            
            # Search for videos
            videos = agent.search_youtube_videos(query, max_results=5)
            
            if not videos:
                self.stdout.write(
                    self.style.WARNING("No videos found for the query")
                )
                return
            
            self.stdout.write(
                self.style.SUCCESS(f"Found {len(videos)} videos:")
            )
            
            for i, video in enumerate(videos, 1):
                self.stdout.write(f"\n{i}. {video['title']}")
                self.stdout.write(f"   Channel: {video['channel']}")
                self.stdout.write(f"   Duration: {video.get('duration', 'Unknown')}")
                self.stdout.write(f"   Views: {video.get('view_count', 0):,}")
                self.stdout.write(f"   Likes: {video.get('like_count', 0):,}")
                self.stdout.write(f"   Quality Score: {video.get('quality_score', 0)}")
                self.stdout.write(f"   URL: {video['video_url']}")
                
        except Exception as e:
            self.stdout.write(
                self.style.ERROR(f"Error testing search: {str(e)}")
            )

    def test_node_processing(self, node_id: str, user_id: str = None):
        """Test processing a specific learning path node"""
        self.stdout.write(f"Testing video generation for node: {node_id}")
        
        try:
            service = VideoGenerationService()
            
            # Check if video resource already exists
            existing_video = service.get_video_resource(node_id, user_id)
            if existing_video:
                self.stdout.write(
                    self.style.WARNING("Video resource already exists for this node:")
                )
                self.stdout.write(f"  Title: {existing_video.get('video_title', 'Unknown')}")
                self.stdout.write(f"  URL: {existing_video.get('video_url', 'Unknown')}")
                self.stdout.write(f"  Relevance Score: {existing_video.get('relevance_score', 0)}")
                
                # Ask if user wants to regenerate
                response = input("\nRegenerate video? (y/N): ")
                if response.lower() != 'y':
                    return
                
                # Regenerate
                result = service.regenerate_video_for_node(node_id, user_id)
            else:
                # Generate new video
                result = service.generate_video_for_node(node_id, user_id)
            
            # Display results
            if result.get('success'):
                self.stdout.write(
                    self.style.SUCCESS("✓ Video generation successful!")
                )
                self.stdout.write(f"Video ID: {result.get('video_id')}")
                self.stdout.write(f"Title: {result.get('video_title')}")
                self.stdout.write(f"URL: {result.get('video_url')}")
                self.stdout.write(f"Relevance Score: {result.get('relevance_score', 0):.2f}")
                
                if result.get('reasoning'):
                    self.stdout.write(f"\nSelection Reasoning:")
                    self.stdout.write(result['reasoning'])
                    
            else:
                self.stdout.write(
                    self.style.ERROR(f"✗ Video generation failed: {result.get('error')}")
                )
                
        except Exception as e:
            self.stdout.write(
                self.style.ERROR(f"Error processing node: {str(e)}")
            )

    def list_pending_nodes(self, user_id: str = None):
        """List all pending video nodes"""
        self.stdout.write("Listing pending video nodes...")
        
        try:
            service = VideoGenerationService()
            pending_nodes = service.list_pending_video_nodes(user_id)
            
            if not pending_nodes:
                self.stdout.write(
                    self.style.WARNING("No pending video nodes found")
                )
                return
            
            self.stdout.write(
                self.style.SUCCESS(f"Found {len(pending_nodes)} pending video nodes:")
            )
            
            for i, node_id in enumerate(pending_nodes, 1):
                self.stdout.write(f"{i}. {node_id}")
                
            # Offer to process them
            if len(pending_nodes) <= 5:
                response = input(f"\nProcess all {len(pending_nodes)} nodes? (y/N): ")
                if response.lower() == 'y':
                    self.process_batch(pending_nodes, user_id)
            else:
                response = input(f"\nProcess first 5 nodes? (y/N): ")
                if response.lower() == 'y':
                    self.process_batch(pending_nodes[:5], user_id)
                    
        except Exception as e:
            self.stdout.write(
                self.style.ERROR(f"Error listing pending nodes: {str(e)}")
            )

    def process_batch(self, node_ids: list, user_id: str = None):
        """Process a batch of nodes"""
        self.stdout.write(f"Processing {len(node_ids)} nodes...")
        
        try:
            service = VideoGenerationService()
            results = service.bulk_generate_videos(node_ids, user_id)
            
            self.stdout.write(
                self.style.SUCCESS(
                    f"Batch processing complete: {results['successful']} successful, {results['failed']} failed"
                )
            )
            
            # Show details for failed nodes
            failed_results = [r for r in results['results'] if not r['success']]
            if failed_results:
                self.stdout.write("\nFailed nodes:")
                for result in failed_results:
                    self.stdout.write(f"  {result['node_id']}: {result['error']}")
                    
        except Exception as e:
            self.stdout.write(
                self.style.ERROR(f"Error in batch processing: {str(e)}")
            )

    def print_help_and_examples(self):
        """Print help information and usage examples"""
        self.stdout.write(
            self.style.SUCCESS("Video Generator Agent Test Command")
        )
        self.stdout.write("\nUsage examples:")
        
        self.stdout.write("\n1. Test YouTube search:")
        self.stdout.write("   python manage.py test_video_generator --search-query 'Python programming tutorial'")
        
        self.stdout.write("\n2. Process a specific node:")
        self.stdout.write("   python manage.py test_video_generator --node-id <node-uuid>")
        
        self.stdout.write("\n3. List pending video nodes:")
        self.stdout.write("   python manage.py test_video_generator --list-pending")
        
        self.stdout.write("\n4. List pending nodes for a specific user:")
        self.stdout.write("   python manage.py test_video_generator --list-pending --user-id <user-uuid>")
        
        self.stdout.write("\nRequired environment variables:")
        self.stdout.write("  - YOUTUBE_API_KEY")
        self.stdout.write("  - OPENAI_API_KEY") 
        self.stdout.write("  - SUPABASE_URL")
        self.stdout.write("  - SUPABASE_SERVICE_KEY") 
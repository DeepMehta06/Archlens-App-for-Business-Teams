"""
Django management command for testing the document generator agent.
"""

import os
from django.core.management.base import BaseCommand
from django.conf import settings
from personalized_learning.agents.document_generator_agent import DocumentGeneratorAgent, generate_document_for_node
from personalized_learning.services.document_generation_service import generate_document_for_user_node
from supabase import create_client

class Command(BaseCommand):
    help = 'Test the document generator agent'

    def add_arguments(self, parser):
        parser.add_argument(
            '--node-id',
            type=str,
            help='Generate document for specific node ID'
        )
        parser.add_argument(
            '--user-id',
            type=str,
            help='User ID for access control (required with --node-id)'
        )
        parser.add_argument(
            '--list-document-nodes',
            action='store_true',
            help='List all document nodes'
        )
        parser.add_argument(
            '--check-env',
            action='store_true',
            help='Check environment variables'
        )
        parser.add_argument(
            '--force-regenerate',
            action='store_true',
            help='Force regenerate document even if it exists'
        )

    def handle(self, *args, **options):
        """Handle the management command."""
        
        if options['check_env']:
            self.check_environment()
            return
        
        if options['list_document_nodes']:
            self.list_document_nodes()
            return
        
        if options['node_id']:
            if not options['user_id']:
                self.stdout.write(
                    self.style.ERROR('--user-id is required when using --node-id')
                )
                return
            
            self.test_document_generation(
                options['node_id'], 
                options['user_id'],
                options.get('force_regenerate', False)
            )
            return
        
        # Show help if no options provided
        self.stdout.write(self.style.WARNING('No action specified. Use --help for options.'))

    def check_environment(self):
        """Check required environment variables."""
        self.stdout.write(self.style.SUCCESS('=== Environment Check ==='))
        
        required_vars = [
            'OPENAI_API_KEY',
            'SUPABASE_URL',
            'SUPABASE_SERVICE_KEY'
        ]
        
        all_present = True
        for var in required_vars:
            value = os.getenv(var)
            if value:
                # Show first 10 and last 4 characters for security
                masked_value = f"{value[:10]}...{value[-4:]}" if len(value) > 14 else "***"
                self.stdout.write(f"✓ {var}: {masked_value}")
            else:
                self.stdout.write(self.style.ERROR(f"✗ {var}: Not set"))
                all_present = False
        
        if all_present:
            self.stdout.write(self.style.SUCCESS('\n✓ All required environment variables are set'))
        else:
            self.stdout.write(self.style.ERROR('\n✗ Some required environment variables are missing'))

    def list_document_nodes(self):
        """List all document nodes in the database."""
        self.stdout.write(self.style.SUCCESS('=== Document Nodes ==='))
        
        try:
            supabase_url = getattr(settings, 'SUPABASE_URL', os.getenv('SUPABASE_URL'))
            supabase_service_key = getattr(settings, 'SUPABASE_SERVICE_KEY', os.getenv('SUPABASE_SERVICE_KEY'))
            
            if not supabase_url or not supabase_service_key:
                self.stdout.write(self.style.ERROR('Supabase credentials not available'))
                return
            
            supabase = create_client(supabase_url, supabase_service_key)
            
            # Get document nodes with metadata
            result = supabase.table('learning_path_nodes').select('''
                id, scope, description, node_type, status, estimated_duration_minutes,
                learning_path_metadata!inner(user_id, skill_name, skill_type)
            ''').eq('node_type', 'document').execute()
            
            if result.data:
                self.stdout.write(f"Found {len(result.data)} document nodes:\n")
                
                for i, node in enumerate(result.data, 1):
                    # Check if document exists
                    doc_result = supabase.table('path_resource_document').select('id, document_title, created_at').eq('node_id', node['id']).execute()
                    has_document = bool(doc_result.data)
                    
                    self.stdout.write(f"{i}. Node ID: {node['id']}")
                    self.stdout.write(f"   Skill: {node['learning_path_metadata']['skill_name']}")
                    self.stdout.write(f"   Scope: {node['scope']}")
                    self.stdout.write(f"   Status: {node['status']}")
                    self.stdout.write(f"   Duration: {node['estimated_duration_minutes']} min")
                    self.stdout.write(f"   User ID: {node['learning_path_metadata']['user_id']}")
                    
                    if has_document:
                        doc = doc_result.data[0]
                        self.stdout.write(f"   📄 Document: {doc['document_title']} (created: {doc['created_at']})")
                    else:
                        self.stdout.write("   📄 Document: Not generated")
                    
                    self.stdout.write("")
            else:
                self.stdout.write("No document nodes found")
                
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"Error listing document nodes: {str(e)}"))

    def test_document_generation(self, node_id: str, user_id: str, force_regenerate: bool = False):
        """Test document generation for a specific node."""
        self.stdout.write(self.style.SUCCESS(f'=== Testing Document Generation ==='))
        self.stdout.write(f"Node ID: {node_id}")
        self.stdout.write(f"User ID: {user_id}")
        self.stdout.write(f"Force Regenerate: {force_regenerate}")
        self.stdout.write("")
        
        try:
            # Use the service layer for proper validation and access control
            result = generate_document_for_user_node(node_id, user_id, force_regenerate)
            
            if result.get("success"):
                self.stdout.write(self.style.SUCCESS("✓ Document generation successful!"))
                
                if result.get("status") == "exists":
                    self.stdout.write(self.style.WARNING("Document already exists:"))
                    doc_info = result.get("document", {})
                    self.stdout.write(f"  Title: {doc_info.get('title', 'N/A')}")
                    self.stdout.write(f"  Word Count: {doc_info.get('word_count', 0):,}")
                    self.stdout.write(f"  Read Time: {doc_info.get('estimated_read_time', 0)} minutes")
                    self.stdout.write(f"  Quality Score: {doc_info.get('quality_score', 0):.2f}")
                    self.stdout.write(f"  Created: {doc_info.get('created_at', 'N/A')}")
                    
                elif result.get("status") == "generated":
                    self.stdout.write(self.style.SUCCESS("New document generated:"))
                    doc_info = result.get("document", {})
                    self.stdout.write(f"  Title: {doc_info.get('title', 'N/A')}")
                    self.stdout.write(f"  Word Count: {doc_info.get('word_count', 0):,}")
                    self.stdout.write(f"  Read Time: {doc_info.get('estimated_read_time', 0)} minutes")
                    self.stdout.write(f"  Quality Score: {doc_info.get('quality_score', 0):.2f}")
                    self.stdout.write(f"  Includes Examples: {doc_info.get('includes_examples', False)}")
                    self.stdout.write(f"  Includes Code: {doc_info.get('includes_code', False)}")
                
            else:
                self.stdout.write(self.style.ERROR(f"✗ Document generation failed: {result.get('error', 'Unknown error')}"))
                
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"✗ Error during document generation: {str(e)}"))

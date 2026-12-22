"""
Path Content Generation Orchestrator

Coordinates sequential generation of learning path content across all node types
using CrewAI v2 framework with proper database storage and progress tracking.
"""

import os
import json
import logging
import asyncio
from typing import Dict, List, Any, Optional
from datetime import datetime
from supabase import create_client, Client
from dotenv import load_dotenv

from .audio_generation_service import AudioGenerationService
from .document_generation_service import DocumentGenerationService
from .video_generation_service import VideoGenerationService
from .article_generation_service import ArticleGenerationService

load_dotenv()
logger = logging.getLogger(__name__)

# Initialize Supabase client
SUPABASE_URL = os.getenv('SUPABASE_URL')
SUPABASE_SERVICE_KEY = os.getenv('SUPABASE_SERVICE_KEY')


class PathContentOrchestrator:
    """Orchestrates sequential content generation for learning path nodes"""
    
    def __init__(self):
        """Initialize the orchestrator with Supabase and generation services"""
        self.supabase = None
        self._init_supabase()
        
        # Initialize content generation services
        self.audio_service = AudioGenerationService()
        self.document_service = DocumentGenerationService()
        self.video_service = VideoGenerationService()
        self.article_service = ArticleGenerationService()
        
        # Service mapping
        self.service_mapping = {
            'audio': self.audio_service,
            'document': self.document_service,
            'video': self.video_service,
            'article': self.article_service
        }
    
    def _init_supabase(self):
        """Initialize Supabase client"""
        try:
            if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
                logger.error("Missing Supabase configuration: URL or service key not set")
                return
            
            self.supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
            logger.info("Supabase client initialized successfully in PathContentOrchestrator")
        except Exception as e:
            logger.error(f"Failed to initialize Supabase client: {str(e)}")
            self.supabase = None
    
    async def generate_path_content(self, path_id: str, user_id: str) -> Dict[str, Any]:
        """
        Generate content for all nodes in a learning path sequentially
        
        Args:
            path_id: Learning path UUID
            user_id: User UUID
            
        Returns:
            Dict containing generation status and results
        """
        try:
            logger.info(f"Starting content generation for path {path_id}")
            
            # Fetch path metadata and nodes
            path_metadata = await self._fetch_path_metadata(path_id)
            if not path_metadata:
                return {
                    'status': 'error',
                    'message': f'Path metadata not found for path {path_id}'
                }
            
            nodes = await self._fetch_path_nodes(path_id)
            if not nodes:
                return {
                    'status': 'error',
                    'message': f'No nodes found for path {path_id}'
                }
            
            # Sort nodes by node_number for sequential processing
            nodes = sorted(nodes, key=lambda x: x.get('node_number', 0))
            
            # Initialize generation tracking
            generation_results = {
                'path_id': path_id,
                'total_nodes': len(nodes),
                'completed_nodes': 0,
                'failed_nodes': 0,
                'node_results': [],
                'started_at': datetime.utcnow().isoformat(),
                'status': 'in_progress'
            }
            
            # Process each node sequentially with robust error handling
            for i, node in enumerate(nodes, 1):
                try:
                    logger.info(f"Processing node {node['node_number']} of type {node['node_type']} ({i}/{len(nodes)})")
                    
                    # Update node status to 'generating'
                    await self._update_node_status(node['id'], 'generating')
                    
                    # Generate content based on node type with timeout protection
                    try:
                        node_result = await self._generate_node_content(
                            node, path_metadata, user_id
                        )
                    except KeyboardInterrupt:
                        logger.warning(f"Node {node['node_number']} generation interrupted by user")
                        node_result = {'status': 'interrupted', 'message': 'Generation was interrupted'}
                    except Exception as gen_error:
                        logger.error(f"Generation error for node {node['node_number']}: {str(gen_error)}")
                        node_result = {'status': 'error', 'message': f'Generation failed: {str(gen_error)}'}
                    
                    # Update node status and results based on outcome
                    if node_result['status'] == 'success':
                        await self._update_node_status(node['id'], 'ready')
                        generation_results['completed_nodes'] += 1
                        logger.info(f"✅ Successfully generated content for node {node['node_number']}")
                    else:
                        await self._update_node_status(node['id'], 'failed')
                        generation_results['failed_nodes'] += 1
                        logger.error(f"❌ Failed to generate content for node {node['node_number']}: {node_result.get('message')}")
                    
                    generation_results['node_results'].append({
                        'node_id': node['id'],
                        'node_number': node['node_number'],
                        'node_type': node['node_type'],
                        'status': node_result['status'],
                        'message': node_result.get('message', ''),
                        'generated_at': datetime.utcnow().isoformat()
                    })
                    
                    # Continue to next node regardless of current node's outcome
                    logger.info(f"Continuing to next node... ({i}/{len(nodes)} completed)")
                    
                except Exception as e:
                    logger.error(f"Critical error processing node {node['node_number']}: {str(e)}")
                    try:
                        await self._update_node_status(node['id'], 'failed')
                    except:
                        pass  # Don't let status update failures stop the workflow
                    
                    generation_results['failed_nodes'] += 1
                    generation_results['node_results'].append({
                        'node_id': node['id'],
                        'node_number': node['node_number'],
                        'node_type': node['node_type'],
                        'status': 'error',
                        'message': str(e),
                        'generated_at': datetime.utcnow().isoformat()
                    })
                    
                    # Always continue to the next node
                    logger.info(f"Continuing to next node despite error... ({i}/{len(nodes)} processed)")
            
            # Update final status
            generation_results['completed_at'] = datetime.utcnow().isoformat()
            if generation_results['failed_nodes'] == 0:
                generation_results['status'] = 'completed'
            elif generation_results['completed_nodes'] > 0:
                generation_results['status'] = 'partial_success'
            else:
                generation_results['status'] = 'failed'
            
            # Update path metadata with generation results
            await self._update_path_generation_status(path_id, generation_results)
            
            logger.info(f"Content generation completed for path {path_id}. "
                       f"Success: {generation_results['completed_nodes']}, "
                       f"Failed: {generation_results['failed_nodes']}")
            
            return {
                'status': 'success',
                'message': 'Content generation completed',
                'results': generation_results
            }
            
        except Exception as e:
            logger.error(f"Error in content generation orchestration: {str(e)}")
            return {
                'status': 'error',
                'message': f'Content generation failed: {str(e)}'
            }
    
    async def _generate_node_content(self, node: Dict, path_metadata: Dict, user_id: str) -> Dict[str, Any]:
        """Generate content for a specific node based on its type"""
        try:
            node_type = node['node_type']
            service = self.service_mapping.get(node_type)
            
            if not service:
                return {
                    'status': 'error',
                    'message': f'No service available for node type: {node_type}'
                }
            
            # Prepare generation context
            generation_context = {
                'node': node,
                'path_metadata': path_metadata,
                'user_id': user_id,
                'skill_context': path_metadata.get('skill_context', {}),
                'learner_profile': path_metadata.get('learner_profile', {})
            }
            
            # Generate content using the appropriate service
            node_id = node['id']
            
            # Run synchronous services in thread pool to prevent blocking
            import asyncio
            import concurrent.futures
            
            if node_type == 'audio':
                result = await service.generate_audio_for_node(node_id, user_id)
            elif node_type == 'document':
                # Run document generation in thread pool since it's synchronous
                loop = asyncio.get_event_loop()
                with concurrent.futures.ThreadPoolExecutor() as executor:
                    result = await loop.run_in_executor(
                        executor, service.generate_document_for_node, node_id, user_id
                    )
            elif node_type == 'video':
                # Run video generation in thread pool since it's synchronous
                loop = asyncio.get_event_loop()
                with concurrent.futures.ThreadPoolExecutor() as executor:
                    result = await loop.run_in_executor(
                        executor, service.generate_video_for_node, node_id, user_id
                    )
            elif node_type == 'article':
                # Article service needs different parameters
                learning_context = {
                    'scope': node.get('scope', ''),
                    'skill_type': 'technical_skills',
                    'learning_objectives': node.get('learning_objectives', []),
                    'key_concepts': node.get('key_concepts', []),
                    'difficulty': node.get('difficulty_level', 'intermediate')
                }
                # Run article generation in thread pool since it's synchronous
                loop = asyncio.get_event_loop()
                with concurrent.futures.ThreadPoolExecutor() as executor:
                    result = await loop.run_in_executor(
                        executor, service.generate_article_for_node, user_id, node_id, learning_context
                    )
            else:
                return {
                    'status': 'error',
                    'message': f'Unsupported node type: {node_type}'
                }
            
            # Normalize the result format
            if isinstance(result, dict):
                if result.get('success'):
                    return {'status': 'success', 'message': 'Content generated successfully'}
                else:
                    return {'status': 'error', 'message': result.get('error', 'Generation failed')}
            else:
                return {'status': 'error', 'message': 'Invalid response from service'}
            
        except Exception as e:
            logger.error(f"Error generating content for node {node.get('id')}: {str(e)}")
            return {
                'status': 'error',
                'message': str(e)
            }
    
    async def _fetch_path_metadata(self, path_id: str) -> Optional[Dict]:
        """Fetch learning path metadata"""
        try:
            if not self.supabase:
                return None
            
            response = self.supabase.table('learning_path_metadata').select('*').eq(
                'id', path_id
            ).execute()
            
            if response.data:
                return response.data[0]
            return None
            
        except Exception as e:
            logger.error(f"Error fetching path metadata: {str(e)}")
            return None
    
    async def _fetch_path_nodes(self, path_id: str) -> Optional[List[Dict]]:
        """Fetch all nodes for a learning path"""
        try:
            if not self.supabase:
                return None
            
            response = self.supabase.table('learning_path_nodes').select('*').eq(
                'path_id', path_id
            ).order('node_number').execute()
            
            return response.data if response.data else []
            
        except Exception as e:
            logger.error(f"Error fetching path nodes: {str(e)}")
            return []
    
    async def _update_node_status(self, node_id: str, status: str):
        """Update the status of a specific node"""
        try:
            if not self.supabase:
                return
            
            self.supabase.table('learning_path_nodes').update({
                'status': status,
                'updated_at': datetime.utcnow().isoformat()
            }).eq('id', node_id).execute()
            
        except Exception as e:
            logger.error(f"Error updating node status: {str(e)}")
    
    async def _update_path_generation_status(self, path_id: str, generation_results: Dict):
        """Update the path metadata with generation results"""
        try:
            if not self.supabase:
                return
            
            self.supabase.table('learning_path_metadata').update({
                'generation_status': generation_results['status'],
                'generation_results': generation_results,
                'content_generated_at': datetime.utcnow().isoformat(),
                'updated_at': datetime.utcnow().isoformat()
            }).eq('id', path_id).execute()
            
        except Exception as e:
            logger.error(f"Error updating path generation status: {str(e)}")
    
    def get_generation_status(self, path_id: str) -> Optional[Dict]:
        """Get the current generation status for a path"""
        try:
            if not self.supabase:
                return None
            
            response = self.supabase.table('learning_path_metadata').select(
                'generation_status, generation_results, content_generated_at'
            ).eq('id', path_id).execute()
            
            if response.data:
                return response.data[0]
            return None
            
        except Exception as e:
            logger.error(f"Error fetching generation status: {str(e)}")
            return None 
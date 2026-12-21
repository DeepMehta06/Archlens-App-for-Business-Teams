"""
Video Generation Service

Integrates the video generator agent with the learning path system.
Provides methods to trigger video generation for specific nodes.
"""

import logging
from typing import Dict, Optional
from django.db import transaction
from django.utils import timezone
from supabase import create_client, Client
from ..agents.video_generator_agent import VideoGeneratorAgent, generate_video_for_node

logger = logging.getLogger(__name__)

class VideoGenerationService:
    """
    Service for generating video resources for learning path nodes
    """
    
    def __init__(self):
        """Initialize the video generation service"""
        self.video_agent = VideoGeneratorAgent()
    
    def generate_video_for_node(self, node_id: str, user_id: str = None) -> Dict:
        """
        Generate a video resource for a specific learning path node
        
        Args:
            node_id: Learning path node ID
            user_id: Optional user ID for validation
            
        Returns:
            Generation result with success status and details
        """
        try:
            logger.info(f"Starting video generation for node {node_id}")
            
            # Validate node exists and belongs to user if provided
            if user_id:
                if not self._validate_node_access(node_id, user_id):
                    return {
                        "success": False,
                        "error": "Node not found or access denied"
                    }
            
            # Check if video resource already exists
            if self._video_resource_exists(node_id):
                return {
                    "success": False,
                    "error": "Video resource already exists for this node",
                    "existing": True
                }
            
            # Update node status to generating
            self._update_node_status(node_id, 'generating')
            
            # Generate video using the agent
            result = self.video_agent.process_video_node(node_id)
            
            # Update node status based on result
            if result.get('success'):
                self._update_node_status(node_id, 'ready')
                logger.info(f"Successfully generated video for node {node_id}")
            else:
                self._update_node_status(node_id, 'failed')
                logger.error(f"Failed to generate video for node {node_id}: {result.get('error')}")
            
            return result
            
        except Exception as e:
            logger.error(f"Error in video generation service for node {node_id}: {str(e)}")
            self._update_node_status(node_id, 'failed')
            return {
                "success": False,
                "error": f"Service error: {str(e)}"
            }
    
    def regenerate_video_for_node(self, node_id: str, user_id: str = None) -> Dict:
        """
        Regenerate a video resource for a node (replaces existing)
        
        Args:
            node_id: Learning path node ID
            user_id: Optional user ID for validation
            
        Returns:
            Generation result
        """
        try:
            # Delete existing video resource if it exists
            if self._video_resource_exists(node_id):
                self._delete_video_resource(node_id)
                logger.info(f"Deleted existing video resource for node {node_id}")
            
            # Generate new video
            return self.generate_video_for_node(node_id, user_id)
            
        except Exception as e:
            logger.error(f"Error regenerating video for node {node_id}: {str(e)}")
            return {
                "success": False,
                "error": f"Regeneration error: {str(e)}"
            }
    
    def get_video_resource(self, node_id: str, user_id: str = None) -> Optional[Dict]:
        """
        Retrieve the video resource for a node
        
        Args:
            node_id: Learning path node ID
            user_id: Optional user ID for validation
            
        Returns:
            Video resource data or None
        """
        try:
            if user_id and not self._validate_node_access(node_id, user_id):
                return None
            
            supabase = self.video_agent.supabase
            if not supabase:
                return None
            
            result = supabase.table('path_resource_video').select('*').eq(
                'node_id', node_id
            ).single().execute()
            
            return result.data if result.data else None
            
        except Exception as e:
            logger.error(f"Error retrieving video resource for node {node_id}: {str(e)}")
            return None
    
    def list_pending_video_nodes(self, user_id: str = None) -> list:
        """
        List all video nodes that need video generation
        
        Args:
            user_id: Optional user ID to filter by
            
        Returns:
            List of node IDs that need video generation
        """
        try:
            supabase = self.video_agent.supabase
            if not supabase:
                return []
            
            # Build query
            query = supabase.table('learning_path_nodes').select(
                'id, learning_path_metadata!inner(user_id)'
            ).eq('node_type', 'video').eq('status', 'pending')
            
            if user_id:
                query = query.eq('learning_path_metadata.user_id', user_id)
            
            result = query.execute()
            
            # Filter out nodes that already have video resources
            pending_nodes = []
            for node in result.data or []:
                if not self._video_resource_exists(node['id']):
                    pending_nodes.append(node['id'])
            
            return pending_nodes
            
        except Exception as e:
            logger.error(f"Error listing pending video nodes: {str(e)}")
            return []
    
    def bulk_generate_videos(self, node_ids: list, user_id: str = None) -> Dict:
        """
        Generate videos for multiple nodes in batch
        
        Args:
            node_ids: List of node IDs
            user_id: Optional user ID for validation
            
        Returns:
            Batch processing results
        """
        results = {
            "total": len(node_ids),
            "successful": 0,
            "failed": 0,
            "results": []
        }
        
        for node_id in node_ids:
            try:
                result = self.generate_video_for_node(node_id, user_id)
                results["results"].append({
                    "node_id": node_id,
                    "success": result.get("success", False),
                    "error": result.get("error")
                })
                
                if result.get("success"):
                    results["successful"] += 1
                else:
                    results["failed"] += 1
                    
            except Exception as e:
                logger.error(f"Error processing node {node_id} in batch: {str(e)}")
                results["results"].append({
                    "node_id": node_id,
                    "success": False,
                    "error": str(e)
                })
                results["failed"] += 1
        
        return results
    
    def _validate_node_access(self, node_id: str, user_id: str) -> bool:
        """
        Validate that the user has access to the node
        
        Args:
            node_id: Learning path node ID
            user_id: User ID
            
        Returns:
            True if user has access, False otherwise
        """
        try:
            supabase = self.video_agent.supabase
            if not supabase:
                return False
            
            result = supabase.table('learning_path_nodes').select(
                'learning_path_metadata!inner(user_id)'
            ).eq('id', node_id).single().execute()
            
            if result.data:
                return result.data['learning_path_metadata']['user_id'] == user_id
            
            return False
            
        except Exception as e:
            logger.error(f"Error validating node access: {str(e)}")
            return False
    
    def _video_resource_exists(self, node_id: str) -> bool:
        """
        Check if a video resource already exists for the node
        
        Args:
            node_id: Learning path node ID
            
        Returns:
            True if resource exists, False otherwise
        """
        try:
            supabase = self.video_agent.supabase
            if not supabase:
                return False
            
            result = supabase.table('path_resource_video').select('id').eq(
                'node_id', node_id
            ).limit(1).execute()
            
            return len(result.data or []) > 0
            
        except Exception as e:
            logger.error(f"Error checking video resource existence: {str(e)}")
            return False
    
    def _update_node_status(self, node_id: str, status: str) -> bool:
        """
        Update the status of a learning path node
        
        Args:
            node_id: Learning path node ID
            status: New status
            
        Returns:
            Success status
        """
        try:
            supabase = self.video_agent.supabase
            if not supabase:
                return False
            
            result = supabase.table('learning_path_nodes').update({
                'status': status,
                'updated_at': timezone.now().isoformat()
            }).eq('id', node_id).execute()
            
            return bool(result.data)
            
        except Exception as e:
            logger.error(f"Error updating node status: {str(e)}")
            return False
    
    def _delete_video_resource(self, node_id: str) -> bool:
        """
        Delete existing video resource for a node
        
        Args:
            node_id: Learning path node ID
            
        Returns:
            Success status
        """
        try:
            supabase = self.video_agent.supabase
            if not supabase:
                return False
            
            result = supabase.table('path_resource_video').delete().eq(
                'node_id', node_id
            ).execute()
            
            return True
            
        except Exception as e:
            logger.error(f"Error deleting video resource: {str(e)}")
            return False

# Convenience functions
def generate_video_for_learning_node(node_id: str, user_id: str = None) -> Dict:
    """
    Convenience function to generate a video for a learning node
    
    Args:
        node_id: Learning path node ID
        user_id: Optional user ID for validation
        
    Returns:
        Generation result
    """
    service = VideoGenerationService()
    return service.generate_video_for_node(node_id, user_id)

def get_video_resource_for_node(node_id: str, user_id: str = None) -> Optional[Dict]:
    """
    Convenience function to get video resource for a node
    
    Args:
        node_id: Learning path node ID
        user_id: Optional user ID for validation
        
    Returns:
        Video resource data or None
    """
    service = VideoGenerationService()
    return service.get_video_resource(node_id, user_id) 
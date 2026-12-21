"""
Document Generation Service

Integrates the document generator agent with the learning path system.
Provides methods to trigger document generation for specific nodes.
"""

import logging
from typing import Dict, Optional
from django.db import transaction
from django.utils import timezone
from supabase import create_client, Client
from ..agents.document_generator_agent import DocumentGeneratorAgent, generate_document_for_node

logger = logging.getLogger(__name__)

class DocumentGenerationService:
    """
    Service for generating document resources for learning path nodes
    """
    
    def __init__(self):
        """Initialize the document generation service"""
        self.document_agent = DocumentGeneratorAgent()
    
    def generate_document_for_node(self, node_id: str, user_id: str = None) -> Dict:
        """
        Generate a document resource for a specific learning path node
        
        Args:
            node_id: Learning path node ID
            user_id: Optional user ID for validation
            
        Returns:
            Generation result with success status and details
        """
        try:
            logger.info(f"Starting document generation for node {node_id}")
            
            # Validate node exists and belongs to user if provided
            if user_id:
                if not self._validate_node_access(node_id, user_id):
                    return {
                        "success": False,
                        "error": "Node not found or access denied"
                    }
            
            # Check if document resource already exists
            if self._document_resource_exists(node_id):
                existing_doc = self._get_existing_document(node_id)
                return {
                    "success": True,
                    "status": "exists",
                    "error": "Document resource already exists for this node",
                    "existing": True,
                    "document": existing_doc
                }
            
            # Update node status to generating
            self._update_node_status(node_id, 'generating')
            
            # Generate document using the agent
            try:
                result = self.document_agent.process_document_node(node_id)
                
                # Update node status based on result
                if result.get('success'):
                    self._update_node_status(node_id, 'ready')
                    logger.info(f"Successfully generated document for node {node_id}")
                    # Add the status to indicate new generation
                    result['status'] = 'generated'
                    return result
                else:
                    self._update_node_status(node_id, 'failed')
                    logger.error(f"Failed to generate document for node {node_id}: {result.get('error')}")
                    return result
                    
            except Exception as gen_error:
                logger.error(f"Document generation exception for node {node_id}: {str(gen_error)}")
                self._update_node_status(node_id, 'failed')
                return {
                    "success": False,
                    "error": f"Document generation failed: {str(gen_error)}"
                }
            
        except Exception as e:
            logger.error(f"Error in document generation service for node {node_id}: {str(e)}")
            self._update_node_status(node_id, 'failed')
            return {
                "success": False,
                "error": f"Service error: {str(e)}"
            }
    
    def regenerate_document_for_node(self, node_id: str, user_id: str = None) -> Dict:
        """
        Regenerate a document resource for a node (replaces existing)
        
        Args:
            node_id: Learning path node ID
            user_id: Optional user ID for validation
            
        Returns:
            Generation result
        """
        try:
            # Delete existing document resource if it exists
            if self._document_resource_exists(node_id):
                self._delete_document_resource(node_id)
                logger.info(f"Deleted existing document resource for node {node_id}")
            
            # Generate new document
            return self.generate_document_for_node(node_id, user_id)
            
        except Exception as e:
            logger.error(f"Error regenerating document for node {node_id}: {str(e)}")
            return {
                "success": False,
                "error": f"Regeneration error: {str(e)}"
            }
    
    def get_document_resource(self, node_id: str, user_id: str = None) -> Optional[Dict]:
        """
        Retrieve the document resource for a node
        
        Args:
            node_id: Learning path node ID
            user_id: Optional user ID for validation
            
        Returns:
            Document resource data or None
        """
        try:
            if user_id and not self._validate_node_access(node_id, user_id):
                return None
            
            supabase = self.document_agent.supabase
            if not supabase:
                return None
            
            result = supabase.table('path_resource_document').select('*').eq(
                'node_id', node_id
            ).single().execute()
            
            return result.data if result.data else None
            
        except Exception as e:
            logger.error(f"Error retrieving document resource for node {node_id}: {str(e)}")
            return None
    
    def list_pending_document_nodes(self, user_id: str = None) -> list:
        """
        List all document nodes that need document generation
        
        Args:
            user_id: Optional user ID to filter by
            
        Returns:
            List of node IDs that need document generation
        """
        try:
            supabase = self.document_agent.supabase
            if not supabase:
                return []
            
            # Build query
            query = supabase.table('learning_path_nodes').select(
                'id, learning_path_metadata!inner(user_id)'
            ).eq('node_type', 'document').eq('status', 'pending')
            
            if user_id:
                query = query.eq('learning_path_metadata.user_id', user_id)
            
            result = query.execute()
            
            # Filter out nodes that already have document resources
            pending_nodes = []
            for node in result.data or []:
                if not self._document_resource_exists(node['id']):
                    pending_nodes.append(node['id'])
            
            return pending_nodes
            
        except Exception as e:
            logger.error(f"Error listing pending document nodes: {str(e)}")
            return []
    
    def bulk_generate_documents(self, node_ids: list, user_id: str = None) -> Dict:
        """
        Generate documents for multiple nodes in batch
        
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
                result = self.generate_document_for_node(node_id, user_id)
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
                logger.error(f"Error generating document for node {node_id}: {str(e)}")
                results["failed"] += 1
                results["results"].append({
                    "node_id": node_id,
                    "success": False,
                    "error": str(e)
                })
        
        logger.info(f"Bulk document generation completed: {results['successful']}/{results['total']} successful")
        return results
    
    def _validate_node_access(self, node_id: str, user_id: str) -> bool:
        """
        Validate that the user has access to the specified node
        
        Args:
            node_id: Learning path node ID
            user_id: User ID to validate
            
        Returns:
            True if user has access, False otherwise
        """
        try:
            supabase = self.document_agent.supabase
            if not supabase:
                return False
            
            result = supabase.table('learning_path_nodes').select(
                'id, learning_path_metadata!inner(user_id)'
            ).eq('id', node_id).eq('learning_path_metadata.user_id', user_id).single().execute()
            
            return bool(result.data)
            
        except Exception as e:
            logger.error(f"Error validating node access for node {node_id}, user {user_id}: {str(e)}")
            return False
    
    def _document_resource_exists(self, node_id: str) -> bool:
        """
        Check if a document resource already exists for the given node
        
        Args:
            node_id: Learning path node ID
            
        Returns:
            True if document resource exists, False otherwise
        """
        try:
            supabase = self.document_agent.supabase
            if not supabase:
                return False
            
            result = supabase.table('path_resource_document').select('id').eq(
                'node_id', node_id
            ).execute()
            
            return len(result.data) > 0
            
        except Exception as e:
            logger.error(f"Error checking document resource existence for node {node_id}: {str(e)}")
            return False
    
    def _get_existing_document(self, node_id: str) -> Optional[Dict]:
        """Get details of existing document for a node"""
        try:
            supabase = self.document_agent.supabase
            if not supabase:
                return None
            
            result = supabase.table('path_resource_document').select(
                'document_title, word_count, estimated_read_time, content_quality_score, created_at'
            ).eq('node_id', node_id).single().execute()
            
            if result.data:
                return {
                    'title': result.data.get('document_title'),
                    'word_count': result.data.get('word_count', 0),
                    'estimated_read_time': result.data.get('estimated_read_time', 0),
                    'quality_score': result.data.get('content_quality_score', 0),
                    'created_at': result.data.get('created_at')
                }
            return None
            
        except Exception as e:
            logger.error(f"Error getting existing document for node {node_id}: {str(e)}")
            return None
    
    def _update_node_status(self, node_id: str, status: str) -> bool:
        """
        Update the status of a learning path node
        
        Args:
            node_id: Learning path node ID
            status: New status value
            
        Returns:
            True if successful, False otherwise
        """
        try:
            supabase = self.document_agent.supabase
            if not supabase:
                return False
            
            result = supabase.table('learning_path_nodes').update({
                'status': status,
                'updated_at': timezone.now().isoformat()
            }).eq('id', node_id).execute()
            
            return bool(result.data)
            
        except Exception as e:
            logger.error(f"Error updating node status for node {node_id}: {str(e)}")
            return False
    
    def _delete_document_resource(self, node_id: str) -> bool:
        """
        Delete existing document resource for a node
        
        Args:
            node_id: Learning path node ID
            
        Returns:
            True if successful, False otherwise
        """
        try:
            supabase = self.document_agent.supabase
            if not supabase:
                return False
            
            result = supabase.table('path_resource_document').delete().eq(
                'node_id', node_id
            ).execute()
            
            return True  # Supabase doesn't return data for delete operations
            
        except Exception as e:
            logger.error(f"Error deleting document resource for node {node_id}: {str(e)}")
            return False


def generate_document_for_user_node(node_id: str, user_id: str, force_regenerate: bool = False) -> Dict:
    """
    Convenience function to generate document for a specific user's node
    
    Args:
        node_id: Learning path node ID
        user_id: User ID for validation
        force_regenerate: Whether to regenerate if document already exists
        
    Returns:
        Generation result
    """
    service = DocumentGenerationService()
    
    if force_regenerate:
        return service.regenerate_document_for_node(node_id, user_id)
    else:
        return service.generate_document_for_node(node_id, user_id)


def get_document_resource_for_node(node_id: str, user_id: str = None) -> Optional[Dict]:
    """
    Convenience function to get document resource for a node
    
    Args:
        node_id: Learning path node ID
        user_id: Optional user ID for validation
        
    Returns:
        Document resource data or None
    """
    service = DocumentGenerationService()
    return service.get_document_resource(node_id, user_id) 
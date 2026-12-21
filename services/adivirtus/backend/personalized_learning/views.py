"""
Learning Path API Views

API endpoints for managing learning path metadata generation.
"""

from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from assessments.authentication import SupabaseAuthentication
import logging
from typing import Dict, Any

from .services.learning_path_service import LearningPathService
from .services.path_content_orchestrator import PathContentOrchestrator

logger = logging.getLogger(__name__)


@api_view(['POST'])
@authentication_classes([SupabaseAuthentication])
@permission_classes([IsAuthenticated])
def generate_path_metadata(request):
    """
    Generate learning path metadata for a specific skill gap
    
    POST /api/learning-paths/generate-metadata/
    Body: {
        "skill_id": "skill_identifier"
    }
    """
    try:
        skill_id = request.data.get('skill_id')
        if not skill_id:
            return Response({
                'error': 'skill_id is required'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Use the Supabase UUID stored in username field
        user_id = str(request.user.username)
        
        # Check if metadata already exists or is being generated
        service = LearningPathService()
        existing_path = service._check_existing_path(user_id, skill_id)
        
        if existing_path:
            if existing_path['status'] == 'generating':
                return Response({
                    'status': 'generating',
                    'message': 'Learning path metadata is already being generated',
                    'path_id': existing_path['id']
                }, status=status.HTTP_200_OK)
            elif existing_path['status'] == 'ready':
                return Response({
                    'status': 'exists',
                    'message': 'Learning path metadata already exists',
                    'path_id': existing_path['id'],
                    'data': existing_path
                }, status=status.HTTP_200_OK)
        
        # Start generation process synchronously for now (can be made async later)
        result = service.generate_path_metadata(user_id, skill_id)
        
        if result['status'] == 'success':
            return Response({
                'status': 'success',
                'message': result['message'],
                'path_id': result['path_id'],
                'data': result.get('metadata', {})
            }, status=status.HTTP_201_CREATED)
        else:
            return Response({
                'error': result['message']
            }, status=status.HTTP_400_BAD_REQUEST)
        
    except Exception as e:
        logger.error(f"Error in generate_path_metadata endpoint: {str(e)}")
        return Response({
            'error': 'Internal server error'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@authentication_classes([SupabaseAuthentication])
@permission_classes([IsAuthenticated])
def get_path_metadata(request, skill_id):
    """
    Get existing learning path metadata for a specific skill
    
    GET /api/learning-paths/metadata/{skill_id}/
    """
    try:
        # Use the Supabase UUID stored in username field
        user_id = str(request.user.username)
        
        service = LearningPathService()
        path_data = service.get_path_metadata(user_id, skill_id)
        
        if not path_data:
            return Response({
                'error': 'Learning path metadata not found'
            }, status=status.HTTP_404_NOT_FOUND)
        
        return Response({
            'status': 'success',
            'data': path_data
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error in get_path_metadata endpoint: {str(e)}")
        return Response({
            'error': 'Internal server error'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@authentication_classes([SupabaseAuthentication])
@permission_classes([IsAuthenticated])
def list_user_paths(request):
    """
    List all learning paths for the authenticated user
    
    GET /api/learning-paths/
    """
    try:
        # Use the Supabase UUID stored in username field
        user_id = str(request.user.username)
        
        service = LearningPathService()
        paths = service.list_user_paths(user_id)
        
        return Response({
            'status': 'success',
            'data': paths
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error in list_user_paths endpoint: {str(e)}")
        return Response({
            'error': 'Internal server error'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@authentication_classes([SupabaseAuthentication])
@permission_classes([IsAuthenticated])
def get_path_status(request, skill_id):
    """
    Get the generation status of a learning path
    
    GET /api/learning-paths/status/{skill_id}/
    """
    try:
        # Use the Supabase UUID stored in username field
        user_id = str(request.user.username)
        
        service = LearningPathService()
        path_data = service._check_existing_path(user_id, skill_id)
        
        if not path_data:
            return Response({
                'status': 'not_found',
                'message': 'No learning path found for this skill'
            }, status=status.HTTP_404_NOT_FOUND)
        
        return Response({
            'status': path_data['status'],
            'path_id': path_data['id'],
            'skill_name': path_data['skill_name'],
            'node_count': path_data.get('node_count', 0),
            'created_at': path_data['created_at'],
            'updated_at': path_data['updated_at']
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error in get_path_status endpoint: {str(e)}")
        return Response({
            'error': 'Internal server error'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
@authentication_classes([SupabaseAuthentication])
@permission_classes([IsAuthenticated])
def generate_path_content(request, path_id):
    """
    Generate content for all nodes in a learning path
    
    POST /api/learning-paths/generate-content/{path_id}/
    """
    try:
        # Use the Supabase UUID stored in username field
        user_id = str(request.user.username)
        
        # Initialize the orchestrator
        orchestrator = PathContentOrchestrator()
        
        # Check if content generation is already in progress
        current_status = orchestrator.get_generation_status(path_id)
        if current_status and current_status.get('generation_status') == 'in_progress':
            return Response({
                'status': 'in_progress',
                'message': 'Content generation is already in progress for this path',
                'path_id': path_id
            }, status=status.HTTP_200_OK)
        
        # Start content generation (this runs asynchronously)
        import asyncio
        
        # Create a new event loop for async execution
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
        
        # Run the content generation
        result = loop.run_until_complete(
            orchestrator.generate_path_content(path_id, user_id)
        )
        
        if result['status'] == 'success':
            return Response({
                'status': 'success',
                'message': 'Content generation completed successfully',
                'path_id': path_id,
                'results': result['results']
            }, status=status.HTTP_200_OK)
        elif result['status'] == 'partial_success':
            return Response({
                'status': 'partial_success',
                'message': 'Content generation completed with some failures',
                'path_id': path_id,
                'results': result['results']
            }, status=status.HTTP_200_OK)
        else:
            return Response({
                'status': 'error',
                'message': result['message'],
                'path_id': path_id
            }, status=status.HTTP_400_BAD_REQUEST)
        
    except Exception as e:
        logger.error(f"Error in generate_path_content endpoint: {str(e)}")
        return Response({
            'error': 'Internal server error',
            'details': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@authentication_classes([SupabaseAuthentication])
@permission_classes([IsAuthenticated])
def get_content_generation_status(request, path_id):
    """
    Get the content generation status for a learning path
    
    GET /api/learning-paths/content-status/{path_id}/
    """
    try:
        # Use the Supabase UUID stored in username field
        user_id = str(request.user.username)
        
        # Initialize the orchestrator
        orchestrator = PathContentOrchestrator()
        
        # Get generation status
        status_data = orchestrator.get_generation_status(path_id)
        
        if not status_data:
            return Response({
                'status': 'not_found',
                'message': 'No content generation data found for this path'
            }, status=status.HTTP_404_NOT_FOUND)
        
        # Also get node statuses
        service = LearningPathService()
        node_statuses = service._get_node_statuses(path_id)
        
        return Response({
            'status': 'success',
            'path_id': path_id,
            'generation_status': status_data.get('generation_status', 'not_started'),
            'generation_results': status_data.get('generation_results', {}),
            'content_generated_at': status_data.get('content_generated_at'),
            'node_statuses': node_statuses
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error in get_content_generation_status endpoint: {str(e)}")
        return Response({
            'error': 'Internal server error',
            'details': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@authentication_classes([SupabaseAuthentication])
@permission_classes([IsAuthenticated])
def get_node_resource(request, node_id):
    """
    Get the resource content for a specific learning path node
    
    GET /api/learning-paths/nodes/{node_id}/resource/
    """
    try:
        # Use the Supabase UUID stored in username field
        user_id = str(request.user.username)
        
        service = LearningPathService()
        resource_data = service.get_node_resource(user_id, node_id)
        
        if not resource_data:
            return Response({
                'error': 'Resource not found for this node'
            }, status=status.HTTP_404_NOT_FOUND)
        
        return Response({
            'status': 'success',
            'data': resource_data
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error in get_node_resource endpoint: {str(e)}")
        return Response({
            'error': 'Internal server error',
            'details': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR) 
"""
Background Tasks for Learning Path Generation

Tasks for handling asynchronous learning path metadata generation.
"""

import logging
from typing import Dict, Any
from ..services.learning_path_service import LearningPathService

logger = logging.getLogger(__name__)


def generate_path_metadata_task(user_id: str, skill_id: str) -> Dict[str, Any]:
    """
    Background task to generate learning path metadata
    
    Args:
        user_id: User UUID
        skill_id: Skill identifier
        
    Returns:
        Dict containing generation result
    """
    try:
        logger.info(f"Starting background task for path metadata generation: user={user_id}, skill={skill_id}")
        
        service = LearningPathService()
        result = service.generate_path_metadata(user_id, skill_id)
        
        logger.info(f"Background task completed: {result['status']}")
        return result
        
    except Exception as e:
        logger.error(f"Background task failed: {str(e)}")
        return {
            'status': 'error',
            'message': f'Background task failed: {str(e)}'
        } 
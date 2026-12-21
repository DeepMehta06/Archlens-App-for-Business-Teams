"""
Audio Generation Service for Personalized Learning Paths

This service provides high-level audio generation functionality for learning path nodes,
integrating the AudioGeneratorAgent with Django and Supabase for comprehensive
educational audio content creation and management.
"""

import os
import json
import logging
import uuid
from typing import Dict, List, Optional, Any
from datetime import datetime
from pathlib import Path
from django.conf import settings
from supabase import create_client, Client
from dotenv import load_dotenv

# Google TTS imports
from google.cloud import texttospeech
import io
import wave

from ..agents.audio_generator_agent import AudioGeneratorAgent

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

load_dotenv()

# Initialize Supabase client
SUPABASE_URL = os.getenv('SUPABASE_URL')
SUPABASE_SERVICE_KEY = os.getenv('SUPABASE_SERVICE_KEY')
GOOGLE_CLOUD_CREDENTIALS = os.getenv('GOOGLE_APPLICATION_CREDENTIALS')

class AudioGenerationService:
    """
    Service for generating educational audio content for learning path nodes.
    
    This service provides:
    - Audio script generation using CrewAI
    - Audio synthesis using Google Text-to-Speech
    - Database storage and metadata management
    - Node status tracking and updates
    - Bulk audio generation capabilities
    """
    
    def __init__(self):
        """Initialize the audio generation service"""
        self.supabase = None
        self.tts_client = None
        self.audio_agent = AudioGeneratorAgent()
        self._init_supabase()
        self._init_google_tts()
        
        # Audio storage directory
        self.audio_storage_dir = Path("backend/data/audio_content")
        self.audio_storage_dir.mkdir(parents=True, exist_ok=True)
        
        logger.info("Audio Generation Service initialized successfully")

    def _init_supabase(self):
        """Initialize Supabase client"""
        try:
            if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
                logger.error("Missing Supabase configuration: URL or service key not set")
                return
            
            self.supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
            logger.info("Supabase client initialized successfully in AudioGenerationService")
        except Exception as e:
            logger.error(f"Failed to initialize Supabase client: {str(e)}")
            self.supabase = None
    
    def _init_google_tts(self):
        """Initialize Google Text-to-Speech client"""
        try:
            if not GOOGLE_CLOUD_CREDENTIALS:
                logger.warning("Google Cloud credentials not found. Audio generation may fail.")
                return
            
            self.tts_client = texttospeech.TextToSpeechClient()
            logger.info("Google TTS client initialized successfully")
        except Exception as e:
            logger.error(f"Failed to initialize Google TTS client: {str(e)}")
            self.tts_client = None

    async def generate_audio_for_node(self, node_id: str, user_id: str) -> Dict[str, Any]:
        """
        Generate audio content for a specific learning path node.
        
        Args:
            node_id: Learning path node ID
            user_id: User ID for validation
            
        Returns:
            Dictionary with generation results
        """
        try:
            logger.info(f"Starting audio generation for node {node_id} (user: {user_id})")
            
            # Validate user access to the node
            if not self._validate_user_node_access(user_id, node_id):
                return {
                    "success": False,
                    "error": "Access denied: User cannot access this learning path node"
                }
            
            # Check if audio already exists for this node
            existing_audio = self._get_existing_audio_resource(node_id)
            if existing_audio:
                logger.info(f"Audio already exists for node {node_id}")
                return {
                    "success": True,
                    "message": "Audio content already exists for this node",
                    "audio_data": existing_audio,
                    "regenerated": False
                }
            
            # Update node status to generating
            self._update_node_status(node_id, 'generating')
            
            # Generate audio using the agent
            result = await self._generate_audio_content({'node': {'id': node_id}, 'user_id': user_id})
            
            if result.get("status") == "success":
                # Update node status to ready
                self._update_node_status(node_id, 'ready')
                
                logger.info(f"Audio generation completed successfully for node {node_id}")
                return {
                    "success": True,
                    "message": "Audio content generated successfully",
                    "audio_data": result.get("audio_data"),
                    "node_id": node_id,
                    "regenerated": False
                }
            else:
                # Update node status to failed
                self._update_node_status(node_id, 'failed')
                
                error_msg = result.get("message", "Unknown error during audio generation")
                logger.error(f"Audio generation failed for node {node_id}: {error_msg}")
                return {
                    "success": False,
                    "error": error_msg
                }
                
        except Exception as e:
            # Update node status to failed
            self._update_node_status(node_id, 'failed')
            
            logger.error(f"Unexpected error in audio generation for node {node_id}: {str(e)}")
            return {
                "success": False,
                "error": f"Audio generation service error: {str(e)}"
            }

    async def regenerate_audio_for_node(self, node_id: str, user_id: str) -> Dict[str, Any]:
        """
        Regenerate audio content for a node (replace existing content).
        
        Args:
            node_id: Learning path node ID
            user_id: User ID for validation
            
        Returns:
            Dictionary with regeneration results
        """
        try:
            logger.info(f"Regenerating audio for node {node_id} (user: {user_id})")
            
            # Validate user access
            if not self._validate_user_node_access(user_id, node_id):
                return {
                    "success": False,
                    "error": "Access denied: User cannot access this learning path node"
                }
            
            # Delete existing audio resource if it exists
            self._delete_existing_audio_resource(node_id)
            
            # Update node status to generating
            self._update_node_status(node_id, 'generating')
            
            # Generate new audio
            result = await self._generate_audio_content({'node': {'id': node_id}, 'user_id': user_id})
            
            if result.get("status") == "success":
                # Update node status to ready
                self._update_node_status(node_id, 'ready')
                
                logger.info(f"Audio regeneration completed successfully for node {node_id}")
                return {
                    "success": True,
                    "message": "Audio content regenerated successfully",
                    "audio_data": result.get("audio_data"),
                    "node_id": node_id,
                    "regenerated": True
                }
            else:
                # Update node status to failed
                self._update_node_status(node_id, 'failed')
                
                error_msg = result.get("message", "Unknown error during audio regeneration")
                logger.error(f"Audio regeneration failed for node {node_id}: {error_msg}")
                return {
                    "success": False,
                    "error": error_msg
                }
                
        except Exception as e:
            # Update node status to failed
            self._update_node_status(node_id, 'failed')
            
            logger.error(f"Unexpected error in audio regeneration for node {node_id}: {str(e)}")
            return {
                "success": False,
                "error": f"Audio regeneration service error: {str(e)}"
            }

    def get_audio_resource(self, node_id: str, user_id: str) -> Dict[str, Any]:
        """
        Retrieve audio resource for a specific node.
        
        Args:
            node_id: Learning path node ID
            user_id: User ID for validation
            
        Returns:
            Dictionary with audio resource data or error
        """
        try:
            # Validate user access
            if not self._validate_user_node_access(user_id, node_id):
                return {
                    "success": False,
                    "error": "Access denied: User cannot access this learning path node"
                }
            
            # Get audio resource
            audio_resource = self._get_existing_audio_resource(node_id)
            
            if audio_resource:
                return {
                    "success": True,
                    "audio_data": audio_resource
                }
            else:
                return {
                    "success": False,
                    "error": "No audio resource found for this node"
                }
                
        except Exception as e:
            logger.error(f"Error retrieving audio resource for node {node_id}: {str(e)}")
            return {
                "success": False,
                "error": f"Error retrieving audio resource: {str(e)}"
            }

    async def bulk_generate_audio(self, node_ids: List[str], user_id: str) -> Dict[str, Any]:
        """
        Generate audio content for multiple nodes.
        
        Args:
            node_ids: List of learning path node IDs
            user_id: User ID for validation
            
        Returns:
            Dictionary with bulk generation results
        """
        try:
            logger.info(f"Starting bulk audio generation for {len(node_ids)} nodes (user: {user_id})")
            
            results = {
                "success": True,
                "total_nodes": len(node_ids),
                "successful_generations": 0,
                "failed_generations": 0,
                "results": []
            }
            
            for node_id in node_ids:
                try:
                    # Generate audio for each node
                    result = await self.generate_audio_for_node(node_id, user_id)
                    
                    if result.get("success"):
                        results["successful_generations"] += 1
                    else:
                        results["failed_generations"] += 1
                    
                    results["results"].append({
                        "node_id": node_id,
                        "success": result.get("success", False),
                        "message": result.get("message", result.get("error", "Unknown result"))
                    })
                    
                except Exception as e:
                    results["failed_generations"] += 1
                    results["results"].append({
                        "node_id": node_id,
                        "success": False,
                        "message": f"Error: {str(e)}"
                    })
                    logger.error(f"Error in bulk generation for node {node_id}: {str(e)}")
            
            # Update overall success status
            if results["failed_generations"] > 0:
                results["success"] = False
                results["message"] = f"Bulk generation completed with {results['failed_generations']} failures"
            else:
                results["message"] = "All audio content generated successfully"
            
            logger.info(f"Bulk audio generation completed: {results['successful_generations']} success, {results['failed_generations']} failed")
            return results
            
        except Exception as e:
            logger.error(f"Unexpected error in bulk audio generation: {str(e)}")
            return {
                "success": False,
                "error": f"Bulk generation service error: {str(e)}"
            }

    def _validate_user_node_access(self, user_id: str, node_id: str) -> bool:
        """
        Validate that a user has access to a specific learning path node.
        
        Args:
            user_id: User ID
            node_id: Learning path node ID
            
        Returns:
            True if user has access, False otherwise
        """
        try:
            if not self.supabase:
                logger.error("Supabase client not available for access validation")
                return False
            
            # Check if the node belongs to a learning path owned by the user
            result = self.supabase.table('learning_path_nodes').select(
                'id, learning_path_metadata!inner(user_id)'
            ).eq('id', node_id).eq('learning_path_metadata.user_id', user_id).execute()
            
            return len(result.data) > 0
            
        except Exception as e:
            logger.error(f"Error validating user access for node {node_id}: {str(e)}")
            return False

    def _get_existing_audio_resource(self, node_id: str) -> Optional[Dict[str, Any]]:
        """
        Check if an audio resource already exists for a node.
        
        Args:
            node_id: Learning path node ID
            
        Returns:
            Audio resource data if exists, None otherwise
        """
        try:
            if not self.supabase:
                return None
            
            result = self.supabase.table('path_resource_audio').select('*').eq('node_id', node_id).execute()
            
            if result.data:
                return result.data[0]
            return None
            
        except Exception as e:
            logger.error(f"Error checking existing audio resource for node {node_id}: {str(e)}")
            return None

    def _delete_existing_audio_resource(self, node_id: str) -> bool:
        """
        Delete existing audio resource for a node.
        
        Args:
            node_id: Learning path node ID
            
        Returns:
            True if successful or no resource exists, False on error
        """
        try:
            if not self.supabase:
                return False
            
            # Delete the audio resource
            result = self.supabase.table('path_resource_audio').delete().eq('node_id', node_id).execute()
            
            logger.info(f"Deleted existing audio resource for node {node_id}")
            return True
            
        except Exception as e:
            logger.error(f"Error deleting existing audio resource for node {node_id}: {str(e)}")
            return False

    def _update_node_status(self, node_id: str, status: str) -> bool:
        """
        Update the status of a learning path node.
        
        Args:
            node_id: Learning path node ID
            status: New status ('pending', 'generating', 'ready', 'failed')
            
        Returns:
            True if successful, False otherwise
        """
        try:
            if not self.supabase:
                return False
            
            result = self.supabase.table('learning_path_nodes').update({
                'status': status,
                'updated_at': datetime.now().isoformat()
            }).eq('id', node_id).execute()
            
            logger.info(f"Updated node {node_id} status to: {status}")
            return True
            
        except Exception as e:
            logger.error(f"Error updating node status for {node_id}: {str(e)}")
            return False

    def get_generation_stats(self, user_id: str) -> Dict[str, Any]:
        """
        Get audio generation statistics for a user.
        
        Args:
            user_id: User ID
            
        Returns:
            Dictionary with generation statistics
        """
        try:
            if not self.supabase:
                return {
                    "success": False,
                    "error": "Database not available"
                }
            
            # Get user's audio resources with node information
            result = self.supabase.table('path_resource_audio').select(
                '*, learning_path_nodes!inner(*, learning_path_metadata!inner(user_id))'
            ).eq('learning_path_nodes.learning_path_metadata.user_id', user_id).execute()
            
            if not result.data:
                return {
                    "success": True,
                    "total_audio_resources": 0,
                    "total_duration_minutes": 0,
                    "total_file_size_mb": 0,
                    "average_quality_score": 0,
                    "generation_breakdown": {}
                }
            
            # Calculate statistics
            total_resources = len(result.data)
            total_duration = sum(resource.get('estimated_listen_time', 0) for resource in result.data)
            total_file_size = sum(resource.get('file_size_bytes', 0) for resource in result.data)
            total_file_size_mb = round(total_file_size / (1024 * 1024), 2)
            
            # Calculate average quality score
            quality_scores = [resource.get('content_quality_score', 0) for resource in result.data if resource.get('content_quality_score')]
            average_quality = round(sum(quality_scores) / len(quality_scores), 2) if quality_scores else 0
            
            # Generation breakdown by difficulty level
            generation_breakdown = {}
            for resource in result.data:
                difficulty = resource.get('difficulty_level', 'unknown')
                generation_breakdown[difficulty] = generation_breakdown.get(difficulty, 0) + 1
            
            return {
                "success": True,
                "total_audio_resources": total_resources,
                "total_duration_minutes": total_duration,
                "total_file_size_mb": total_file_size_mb,
                "average_quality_score": average_quality,
                "generation_breakdown": generation_breakdown
            }
            
        except Exception as e:
            logger.error(f"Error getting generation stats for user {user_id}: {str(e)}")
            return {
                "success": False,
                "error": f"Error retrieving statistics: {str(e)}"
            }

    async def _generate_audio_content(self, generation_context: Dict[str, Any]) -> Dict[str, Any]:
        """
        Generate audio content for a learning path node
        
        Args:
            generation_context: Context containing node, path metadata, and user info
            
        Returns:
            Dict containing generation status and results
        """
        try:
            node = generation_context['node']
            path_metadata = generation_context['path_metadata']
            user_id = generation_context['user_id']
            
            logger.info(f"Starting audio content generation for node {node['id']}")
            
            # Generate audio script using CrewAI agent
            script_result = await self._generate_audio_script(generation_context)
            if script_result['status'] != 'success':
                return script_result
            
            audio_script = script_result['script']
            
            # Convert script to speech using Google TTS
            audio_result = await self._text_to_speech(audio_script, node)
            if audio_result['status'] != 'success':
                return audio_result
            
            # Store audio content in database
            storage_result = await self._store_audio_content(
                node, audio_script, audio_result, path_metadata, user_id
            )
            
            if storage_result['status'] == 'success':
                logger.info(f"Successfully generated and stored audio content for node {node['id']}")
                return {
                    'status': 'success',
                    'message': 'Audio content generated successfully',
                    'audio_id': storage_result['audio_id'],
                    'file_path': audio_result['file_path'],
                    'duration_seconds': audio_result.get('duration_seconds', 0)
                }
            else:
                return storage_result
                
        except Exception as e:
            logger.error(f"Error in audio content generation: {str(e)}")
            return {
                'status': 'error',
                'message': f'Audio generation failed: {str(e)}'
            }
    
    async def _generate_audio_script(self, generation_context: Dict[str, Any]) -> Dict[str, Any]:
        """Generate audio script using CrewAI agent"""
        try:
            node = generation_context['node']
            path_metadata = generation_context['path_metadata']
            
            # Prepare context for the audio generation agent
            agent_context = {
                'node_scope': node.get('scope', ''),
                'node_description': node.get('description', ''),
                'learning_objectives': node.get('learning_objectives', []),
                'key_concepts': node.get('key_concepts', []),
                'difficulty_level': node.get('difficulty_level', 'intermediate'),
                'estimated_duration': node.get('estimated_duration_minutes', 15),
                'skill_context': path_metadata.get('skill_context', {}),
                'learner_profile': generation_context.get('learner_profile', {})
            }
            
            # Generate script using the audio agent
            script_result = await self.audio_agent.generate_audio_script(agent_context)
            
            if script_result.get('status') == 'success':
                return {
                    'status': 'success',
                    'script': script_result['script']
                }
            else:
                return {
                    'status': 'error',
                    'message': f"Script generation failed: {script_result.get('message', 'Unknown error')}"
                }
                
        except Exception as e:
            logger.error(f"Error generating audio script: {str(e)}")
            return {
                'status': 'error',
                'message': f'Script generation failed: {str(e)}'
            }
    
    async def _text_to_speech(self, text: str, node: Dict) -> Dict[str, Any]:
        """Convert text to speech using Google TTS"""
        try:
            if not self.tts_client:
                return {
                    'status': 'error',
                    'message': 'Google TTS client not initialized'
                }
            
            # Configure TTS request
            synthesis_input = texttospeech.SynthesisInput(text=text)
            
            # Voice configuration - can be made configurable based on learner preferences
            voice = texttospeech.VoiceSelectionParams(
                language_code="en-US",
                name="en-US-Neural2-F",  # High-quality neural voice
                ssml_gender=texttospeech.SsmlVoiceGender.FEMALE
            )
            
            # Audio configuration
            audio_config = texttospeech.AudioConfig(
                audio_encoding=texttospeech.AudioEncoding.MP3,
                speaking_rate=1.0,  # Normal speed
                pitch=0.0,  # Normal pitch
                volume_gain_db=0.0  # Normal volume
            )
            
            # Perform TTS request
            response = self.tts_client.synthesize_speech(
                input=synthesis_input,
                voice=voice,
                audio_config=audio_config
            )
            
            # Generate unique filename
            audio_filename = f"audio_{node['id']}_{uuid.uuid4().hex[:8]}.mp3"
            audio_file_path = self.audio_storage_dir / audio_filename
            
            # Save audio file
            with open(audio_file_path, 'wb') as audio_file:
                audio_file.write(response.audio_content)
            
            # Calculate approximate duration (rough estimate)
            # For more accurate duration, we'd need to use a library like mutagen
            word_count = len(text.split())
            estimated_duration = max(30, word_count * 0.5)  # ~0.5 seconds per word, min 30 seconds
            
            logger.info(f"Audio file generated: {audio_file_path}")
            
            return {
                'status': 'success',
                'file_path': str(audio_file_path),
                'filename': audio_filename,
                'duration_seconds': int(estimated_duration),
                'file_size_bytes': audio_file_path.stat().st_size
            }
            
        except Exception as e:
            logger.error(f"Error in text-to-speech conversion: {str(e)}")
            return {
                'status': 'error',
                'message': f'Text-to-speech conversion failed: {str(e)}'
            }
    
    async def _store_audio_content(self, node: Dict, script: str, audio_result: Dict, 
                                 path_metadata: Dict, user_id: str) -> Dict[str, Any]:
        """Store audio content in the path_resource_audio table"""
        try:
            if not self.supabase:
                return {
                    'status': 'error',
                    'message': 'Supabase client not initialized'
                }
            
            # Parse script sections if it's structured
            script_sections = self._parse_script_sections(script)
            
            # Prepare audio record
            audio_record = {
                'id': str(uuid.uuid4()),
                'node_id': node['id'],
                'audio_title': f"Audio Content: {node.get('scope', 'Learning Content')}",
                'audio_content': script,
                'audio_summary': self._generate_audio_summary(script),
                'audio_file_path': audio_result['file_path'],
                'audio_file_url': None,  # Could be set if uploading to cloud storage
                'audio_duration_seconds': audio_result['duration_seconds'],
                'estimated_listen_time': audio_result['duration_seconds'],
                'scope': node.get('scope', ''),
                'description': node.get('description', ''),
                'learning_objectives': node.get('learning_objectives', []),
                'key_concepts': node.get('key_concepts', []),
                'prerequisites': node.get('prerequisites', []),
                'content_context': node.get('content_context', ''),
                'difficulty_level': node.get('difficulty_level', 'intermediate'),
                'script_sections': script_sections,
                'word_count': len(script.split()),
                'generated_by': 'google_tts',
                'generation_prompt': 'Generated using CrewAI audio agent and Google TTS',
                'content_quality_score': 0.85,  # Default quality score
                'generation_parameters': {
                    'voice': 'en-US-Neural2-F',
                    'language': 'en-US',
                    'speaking_rate': 1.0,
                    'pitch': 0.0
                },
                'includes_examples': 'example' in script.lower(),
                'includes_exercises': 'exercise' in script.lower() or 'practice' in script.lower(),
                'includes_technical_terms': any(term in script.lower() for term in ['api', 'function', 'method', 'class', 'algorithm']),
                'file_format': 'mp3',
                'file_size_bytes': audio_result['file_size_bytes'],
                'sample_rate': 24000,  # Google TTS default
                'language': 'en-US',
                'created_at': datetime.utcnow().isoformat(),
                'updated_at': datetime.utcnow().isoformat()
            }
            
            # Insert into database
            response = self.supabase.table('path_resource_audio').insert(audio_record).execute()
            
            if response.data:
                logger.info(f"Audio content stored successfully with ID: {audio_record['id']}")
                return {
                    'status': 'success',
                    'audio_id': audio_record['id'],
                    'message': 'Audio content stored successfully'
                }
            else:
                return {
                    'status': 'error',
                    'message': 'Failed to store audio content in database'
                }
                
        except Exception as e:
            logger.error(f"Error storing audio content: {str(e)}")
            return {
                'status': 'error',
                'message': f'Failed to store audio content: {str(e)}'
            }
    
    def _parse_script_sections(self, script: str) -> List[Dict]:
        """Parse script into sections for better organization"""
        try:
            sections = []
            lines = script.split('\n')
            current_section = {'title': 'Introduction', 'content': '', 'timestamp': 0}
            
            for line in lines:
                line = line.strip()
                if not line:
                    continue
                
                # Check if line is a section header (simple heuristic)
                if (line.startswith('#') or 
                    line.isupper() and len(line.split()) <= 5 or
                    line.endswith(':') and len(line.split()) <= 3):
                    
                    # Save current section if it has content
                    if current_section['content'].strip():
                        sections.append(current_section)
                    
                    # Start new section
                    current_section = {
                        'title': line.replace('#', '').replace(':', '').strip(),
                        'content': '',
                        'timestamp': len(sections) * 30  # Rough estimate
                    }
                else:
                    current_section['content'] += line + ' '
            
            # Add final section
            if current_section['content'].strip():
                sections.append(current_section)
            
            return sections if sections else [{'title': 'Content', 'content': script, 'timestamp': 0}]
            
        except Exception as e:
            logger.error(f"Error parsing script sections: {str(e)}")
            return [{'title': 'Content', 'content': script, 'timestamp': 0}]
    
    def _generate_audio_summary(self, script: str) -> str:
        """Generate a brief summary of the audio content"""
        try:
            # Simple extractive summary - take first 2 sentences
            sentences = script.split('.')
            summary_sentences = [s.strip() for s in sentences[:2] if s.strip()]
            summary = '. '.join(summary_sentences)
            
            if len(summary) > 200:
                summary = summary[:197] + "..."
            
            return summary if summary else "Audio content for learning path node."
            
        except Exception as e:
            logger.error(f"Error generating audio summary: {str(e)}")
            return "Audio content for learning path node." 
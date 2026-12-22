"""
Learning Path Service

Service layer for managing learning path metadata generation,
coordinating between data sources and the ADDIE agent.
"""

from supabase import create_client, Client
import os
import logging
from typing import Dict, List, Optional, Any
from dotenv import load_dotenv
import json
from datetime import datetime

from ..agents.addie_agent import ADDIEAgent
from ..models.path_metadata import PathMetadata, PathNode

load_dotenv()
logger = logging.getLogger(__name__)

# Initialize Supabase client
SUPABASE_URL = os.getenv('SUPABASE_URL')
SUPABASE_SERVICE_KEY = os.getenv('SUPABASE_SERVICE_KEY')


class LearningPathService:
    """Service for managing learning path metadata generation"""
    
    def __init__(self):
        """Initialize the service with Supabase client and ADDIE agent"""
        self.supabase = None
        self.addie_agent = ADDIEAgent()
        self._init_supabase()
    
    def _init_supabase(self):
        """Initialize Supabase client"""
        try:
            if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
                logger.error("Missing Supabase configuration: URL or service key not set")
                return
            
            self.supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
            logger.info("Supabase client initialized successfully in LearningPathService")
        except Exception as e:
            logger.error(f"Failed to initialize Supabase client: {str(e)}")
            self.supabase = None
    
    def generate_path_metadata(self, user_id: str, skill_id: str) -> Dict[str, Any]:
        """
        Generate learning path metadata for a specific skill gap
        
        Args:
            user_id: User UUID
            skill_id: Skill identifier
            
        Returns:
            Dict containing generation status and metadata
        """
        try:
            logger.info(f"Starting path metadata generation for user {user_id}, skill {skill_id}")
            
            # Check if metadata already exists
            existing_path = self._check_existing_path(user_id, skill_id)
            if existing_path:
                logger.info(f"Path metadata already exists for skill {skill_id}, status: {existing_path.get('status')}")
                
                # If the existing path is in a completed state (ready/failed), regenerate it
                # If it's currently generating, return the existing path info
                if existing_path.get('status') in ['ready', 'failed']:
                    logger.info(f"Regenerating path metadata for skill {skill_id}")
                    # Delete existing nodes first to avoid conflicts
                    try:
                        self.supabase.table('learning_path_nodes').delete().eq('path_id', existing_path['id']).execute()
                    except Exception as e:
                        logger.warning(f"Error deleting existing nodes: {str(e)}")
                    
                    # Use existing path record for regeneration
                    path_metadata = existing_path
                else:
                    # Path is currently being generated
                    return {
                        'status': 'generating',
                        'message': 'Learning path metadata is currently being generated',
                        'path_id': existing_path['id']
                    }
            
                        # Fetch skill gap data
            skill_gap_data = self._fetch_skill_gap_data(user_id, skill_id)
            if not skill_gap_data:
                return {
                    'status': 'error',
                    'message': f'Skill gap data not found for skill {skill_id}'
                }

            # Fetch learner profile
            learner_profile = self._fetch_learner_profile(user_id)
            if not learner_profile:
                return {
                    'status': 'error',
                    'message': f'Learner profile not found for user {user_id}'
                }

            # Create initial path metadata record (or use existing if regenerating)
            if 'path_metadata' not in locals():
                path_metadata = self._create_initial_path_record(user_id, skill_gap_data, learner_profile)
            else:
                # Update existing path metadata status to generating
                try:
                    self.supabase.table('learning_path_metadata').update({
                        'status': 'generating',
                        'skill_gap_context': skill_gap_data,
                        'learner_profile_context': learner_profile,
                        'updated_at': datetime.utcnow().isoformat()
                    }).eq('id', path_metadata['id']).execute()
                except Exception as e:
                    logger.warning(f"Error updating existing path status: {str(e)}")
            
            # Generate metadata using ADDIE agent
            addie_results = self.addie_agent.generate_metadata(skill_gap_data, learner_profile)
            
            # Save complete metadata
            self._save_complete_metadata(path_metadata['id'], addie_results, skill_gap_data, learner_profile)
            
            logger.info(f"Successfully generated path metadata for skill {skill_id}")
            return {
                'status': 'success',
                'message': 'Learning path metadata generated successfully',
                'path_id': path_metadata['id'],
                'metadata': addie_results
            }
            
        except Exception as e:
            logger.error(f"Error generating path metadata: {str(e)}")
            return {
                'status': 'error',
                'message': f'Failed to generate path metadata: {str(e)}'
            }
    
    def _check_existing_path(self, user_id: str, skill_id: str) -> Optional[Dict]:
        """Check if path metadata already exists"""
        try:
            if not self.supabase:
                return None
            
            response = self.supabase.table('learning_path_metadata').select('*').eq(
                'user_id', user_id
            ).eq('skill_id', skill_id).execute()
            
            if response.data:
                return response.data[0]
            return None
            
        except Exception as e:
            logger.error(f"Error checking existing path: {str(e)}")
            return None
    
    def _fetch_skill_gap_data(self, user_id: str, skill_id: str) -> Optional[Dict]:
        """Fetch skill gap data from baseline_skill_matrix"""
        try:
            if not self.supabase:
                return None
            
            logger.info(f"Fetching skill gap data for user {user_id}, skill {skill_id}")
            
            # Fetch from baseline_skill_matrix table
            response = self.supabase.table('baseline_skill_matrix').select(
                'gap_analysis_dashboard'
            ).eq('user_id', user_id).execute()
            
            if not response.data:
                logger.warning(f"No baseline skill matrix found for user {user_id}")
                return None
            
            gap_analysis_dashboard = response.data[0].get('gap_analysis_dashboard', {})
            
            # Extract specific skill data from all gap categories
            skill_data = None
            for category in ['technical_skill_gaps', 'soft_skill_gaps', 'domain_knowledge_gaps', 'sop_skill_gaps']:
                gaps = gap_analysis_dashboard.get(category, [])
                for gap in gaps:
                    if gap.get('id') == skill_id or gap.get('name') == skill_id:
                        skill_data = gap
                        break
                if skill_data:
                    break
            
            if not skill_data:
                logger.warning(f"Skill {skill_id} not found in gap analysis")
                return None
            
            # Calculate gap percentage
            competency = skill_data.get('competency', 0)
            competency_level = skill_data.get('competency_level', 100)  # Ideal level
            gap_percentage = max(0, competency_level - competency)
            
            # Structure the skill gap data
            structured_data = {
                'id': skill_data.get('id', skill_id),
                'skill_name': skill_data.get('name', 'Unknown Skill'),
                'skill_type': self._determine_skill_type(skill_data.get('category', '')),
                'competency': competency,
                'competency_level': competency_level,
                'gap_percentage': gap_percentage,
                'root_problem': skill_data.get('root_problem', ''),
                'evidence': skill_data.get('evidence', ''),
                'description': skill_data.get('description', ''),
                'business_impact': skill_data.get('business_impact', ''),
                'procedural_requirements': skill_data.get('procedural_requirements', []),
                'compliance_requirements': skill_data.get('compliance_requirements', []),
                'assessment_details': skill_data.get('assessment_details', {})
            }
            
            logger.info(f"Successfully fetched skill gap data for {skill_data.get('name')}")
            return structured_data
            
        except Exception as e:
            logger.error(f"Error fetching skill gap data: {str(e)}")
            return None
    
    def _determine_skill_type(self, category: str) -> str:
        """Determine skill type from category"""
        category_lower = category.lower()
        if 'technical' in category_lower:
            return 'technical_skills'
        elif 'soft' in category_lower:
            return 'soft_skills'
        elif 'domain' in category_lower:
            return 'domain_knowledge'
        elif 'sop' in category_lower:
            return 'sop'
        else:
            return 'technical_skills'  # Default
    
    def _fetch_learner_profile(self, user_id: str) -> Optional[Dict]:
        """Fetch learner profile from lsa_result table"""
        try:
            if not self.supabase:
                return None
            
            logger.info(f"Fetching learner profile for user {user_id}")
            
            # Get the most recent lsa_result for the user
            response = self.supabase.table('lsa_result').select(
                'interpreted_result'
            ).eq('user_id', user_id).order('created_at', desc=True).limit(1).execute()
            
            if not response.data:
                logger.warning(f"No LSA result found for user {user_id}")
                return self._create_default_learner_profile()
            
            interpreted_result = response.data[0].get('interpreted_result', {})
            
            # Extract relevant learner profile data
            profile_data = {
                'learning_approaches': {
                    'primary': interpreted_result.get('learning_approaches', {}).get('primary', 'visual'),
                    'secondary': interpreted_result.get('learning_approaches', {}).get('secondary', 'reading')
                },
                'content_preferences': interpreted_result.get('content_preferences', ['documents', 'videos']),
                'cognitive_profile': interpreted_result.get('cognitive_profile', {}),
                'optimal_conditions': interpreted_result.get('optimal_conditions', {}),
                'phase_duration': interpreted_result.get('phase_duration', 'medium'),
                'content_recommendations': interpreted_result.get('content_recommendations', {}),
                'learning_velocity': interpreted_result.get('learning_velocity', {}),
                'style_distribution': interpreted_result.get('style_distribution', {})
            }
            
            logger.info(f"Successfully fetched learner profile for user {user_id}")
            return profile_data
            
        except Exception as e:
            logger.error(f"Error fetching learner profile: {str(e)}")
            return self._create_default_learner_profile()
    
    def _create_default_learner_profile(self) -> Dict:
        """Create default learner profile if none found"""
        return {
            'learning_approaches': {
                'primary': 'visual',
                'secondary': 'reading'
            },
            'content_preferences': ['documents', 'videos'],
            'cognitive_profile': {
                'prefers_chunked_learning': True,
                'cognitive_load_preference': 'medium'
            },
            'optimal_conditions': {
                'environment': 'quiet',
                'time_of_day': 'morning'
            },
            'phase_duration': 'medium',
            'content_recommendations': {
                'format_preferences': ['structured', 'interactive'],
                'delivery_method': 'progressive'
            },
            'learning_velocity': {
                'estimated_velocity': 1.0
            },
            'style_distribution': {
                'primary_style': 'visual'
            }
        }
    
    def _create_initial_path_record(self, user_id: str, skill_gap_data: Dict, learner_profile: Dict) -> Dict:
        """Create initial path metadata record in database"""
        try:
            if not self.supabase:
                raise Exception("Supabase client not initialized")
            
            initial_data = {
                'user_id': user_id,
                'skill_id': skill_gap_data['id'],
                'skill_name': skill_gap_data['skill_name'],
                'skill_type': skill_gap_data['skill_type'],
                'gap_percentage': skill_gap_data['gap_percentage'],
                'node_count': 0,  # Will be updated after ADDIE analysis
                'status': 'generating',
                'skill_gap_context': skill_gap_data,
                'learner_profile_context': learner_profile
            }
            
            response = self.supabase.table('learning_path_metadata').insert(initial_data).execute()
            
            if response.data:
                return response.data[0]
            else:
                raise Exception("Failed to create initial path record")
                
        except Exception as e:
            logger.error(f"Error creating initial path record: {str(e)}")
            raise
    
    def _save_complete_metadata(self, path_id: str, addie_results: Dict, skill_gap_data: Dict, learner_profile: Dict):
        """Save complete metadata after ADDIE analysis"""
        try:
            if not self.supabase:
                raise Exception("Supabase client not initialized")
            
            # Update path metadata record
            # Ensure total_estimated_hours is converted to float/int for database
            estimated_hours = addie_results.get('analysis', {}).get('estimated_total_hours', 0)
            if isinstance(estimated_hours, str):
                try:
                    estimated_hours = float(estimated_hours)
                except (ValueError, TypeError):
                    estimated_hours = 0
            
            update_data = {
                'node_count': len(addie_results.get('nodes', [])),
                'total_estimated_hours': estimated_hours,
                'difficulty_level': addie_results.get('analysis', {}).get('learning_difficulty', 'medium'),
                'status': 'ready',
                'analysis_results': addie_results.get('analysis', {}),
                'design_decisions': addie_results.get('design', {}),
                'learning_objectives': addie_results.get('learning_objectives', []),
                'success_criteria': addie_results.get('success_criteria', []),
                'prerequisites': addie_results.get('prerequisites', []),
                'updated_at': datetime.utcnow().isoformat()
            }
            
            # Update the path metadata
            self.supabase.table('learning_path_metadata').update(update_data).eq('id', path_id).execute()
            
            # Create node records
            for node_data in addie_results.get('nodes', []):
                node_record = {
                    'path_id': path_id,
                    'node_number': node_data['node_number'],
                    'node_type': node_data['node_type'],
                    'scope': node_data['scope'],
                    'description': node_data['description'],
                    'gap_reduction_percentage': node_data['gap_reduction_percentage'],
                    'estimated_duration_minutes': node_data['estimated_duration_minutes'],
                    'learning_objectives': node_data['learning_objectives'],
                    'key_concepts': node_data['key_concepts'],
                    'prerequisites': node_data['prerequisites'],
                    'difficulty_level': node_data['difficulty_level'],
                    'content_context': {
                        'skill_context': skill_gap_data,
                        'learner_context': learner_profile,
                        'node_specific_context': node_data
                    },
                    'status': 'pending'
                }
                
                self.supabase.table('learning_path_nodes').insert(node_record).execute()
            
            logger.info(f"Successfully saved complete metadata for path {path_id}")
            
        except Exception as e:
            logger.error(f"Error saving complete metadata: {str(e)}")
            # Update status to failed
            try:
                self.supabase.table('learning_path_metadata').update({
                    'status': 'failed'
                }).eq('id', path_id).execute()
            except:
                pass
            raise
    
    def get_path_metadata(self, user_id: str, skill_id: str) -> Optional[Dict]:
        """Get existing path metadata for a skill"""
        try:
            if not self.supabase:
                return None
            
            # Fetch path metadata
            path_response = self.supabase.table('learning_path_metadata').select('*').eq(
                'user_id', user_id
            ).eq('skill_id', skill_id).execute()
            
            if not path_response.data:
                return None
            
            path_data = path_response.data[0]
            
            # Fetch associated nodes
            nodes_response = self.supabase.table('learning_path_nodes').select('*').eq(
                'path_id', path_data['id']
            ).order('node_number').execute()
            
            path_data['nodes'] = nodes_response.data if nodes_response.data else []
            
            return path_data
            
        except Exception as e:
            logger.error(f"Error fetching path metadata: {str(e)}")
            return None
    
    def list_user_paths(self, user_id: str) -> List[Dict]:
        """List all learning paths for a user"""
        try:
            if not self.supabase:
                return []
            
            response = self.supabase.table('learning_path_metadata').select('*').eq(
                'user_id', user_id
            ).order('created_at', desc=True).execute()
            
            return response.data if response.data else []
            
        except Exception as e:
            logger.error(f"Error listing user paths: {str(e)}")
            return []
    
    def _get_node_statuses(self, path_id: str) -> List[Dict[str, Any]]:
        """Get the status of all nodes for a learning path"""
        try:
            if not self.supabase:
                return []
            
            response = self.supabase.table('learning_path_nodes').select(
                'id, node_number, node_type, status, updated_at'
            ).eq('path_id', path_id).order('node_number').execute()
            
            return response.data if response.data else []
            
        except Exception as e:
            logger.error(f"Error fetching node statuses: {str(e)}")
            return []

    def get_node_resource(self, user_id: str, node_id: str) -> Optional[Dict]:
        """Get the resource content for a specific learning path node"""
        try:
            if not self.supabase:
                return None
            
            # First get the node details to check if it belongs to user
            node_response = self.supabase.table('learning_path_nodes').select(
                'id, path_id, node_type, scope, description, learning_objectives, key_concepts'
            ).eq('id', node_id).execute()
            
            if not node_response.data:
                logger.warning(f"Node {node_id} not found")
                return None
            
            node = node_response.data[0]
            
            # Verify node belongs to user
            path_response = self.supabase.table('learning_path_metadata').select('user_id').eq(
                'id', node['path_id']
            ).execute()
            
            if not path_response.data or path_response.data[0]['user_id'] != user_id:
                logger.warning(f"Node {node_id} does not belong to user {user_id}")
                return None
            
            # Get resource content based on node type
            resource_content = None
            resource_type = node['node_type']
            
            if resource_type == 'document':
                doc_response = self.supabase.table('path_resource_document').select('*').eq(
                    'node_id', node_id
                ).execute()
                if doc_response.data:
                    resource_content = doc_response.data[0]
                    
            elif resource_type == 'article':
                article_response = self.supabase.table('path_resource_article').select('*').eq(
                    'node_id', node_id
                ).execute()
                if article_response.data:
                    resource_content = article_response.data[0]
                    
            elif resource_type == 'audio':
                audio_response = self.supabase.table('path_resource_audio').select('*').eq(
                    'node_id', node_id
                ).execute()
                if audio_response.data:
                    resource_content = audio_response.data[0]
                    
            elif resource_type == 'video':
                video_response = self.supabase.table('path_resource_video').select('*').eq(
                    'node_id', node_id
                ).execute()
                if video_response.data:
                    resource_content = video_response.data[0]
            
            if not resource_content:
                logger.warning(f"No resource content found for node {node_id} of type {resource_type}")
                return None
            
            # Combine node metadata with resource content
            result = {
                'node': {
                    'id': node['id'],
                    'node_type': node['node_type'],
                    'scope': node['scope'],
                    'description': node['description'],
                    'learning_objectives': node.get('learning_objectives', []),
                    'key_concepts': node.get('key_concepts', [])
                },
                'resource': resource_content
            }
            
            logger.info(f"Successfully fetched resource for node {node_id}")
            return result
            
        except Exception as e:
            logger.error(f"Error fetching node resource: {str(e)}")
            return None 
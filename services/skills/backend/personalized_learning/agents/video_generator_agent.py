"""
Video Generator Agent for Learning Paths

This agent searches YouTube for educational videos that match learning objectives
and saves the best match to the path_resource_video table using modern CrewAI patterns.
"""

import os
import json
import logging
from typing import Dict, List, Optional, Any
from datetime import datetime
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from crewai import Agent, Task, Crew
from crewai_tools import tool
from supabase import create_client, Client
import re
from dotenv import load_dotenv

# Import LiteLLM utilities
from ..utils.llm_utils import create_optimized_chat_llm, disable_token_callbacks

# Import LiteLLM utilities
from ..utils.llm_utils import create_optimized_chat_llm, disable_token_callbacks

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Load environment variables
load_dotenv()



class VideoGeneratorAgent:
    """
    AI agent for generating educational video content using YouTube Data API v3
    and CrewAI for intelligent video curation with modern patterns.
    """
    
    def __init__(self):
        """Initialize the video generator agent with API clients"""
        # Disable token callbacks before initialization
        disable_token_callbacks()
        
        self.youtube_api_key = os.getenv('YOUTUBE_API_KEY')
        self.openai_api_key = os.getenv('OPENAI_API_KEY')
        self.supabase_url = os.getenv('SUPABASE_URL')
        self.supabase_service_key = os.getenv('SUPABASE_SERVICE_KEY')
        
        # Initialize YouTube API client
        if not self.youtube_api_key:
            logger.error("YOUTUBE_API_KEY environment variable is not set")
            raise ValueError("YOUTUBE_API_KEY environment variable is required")
        
        try:
            self.youtube = build('youtube', 'v3', developerKey=self.youtube_api_key)
            logger.info("YouTube Data API client initialized successfully")
        except Exception as e:
            logger.error(f"Failed to initialize YouTube API client: {str(e)}")
            raise
            
        # Initialize Supabase client
        if self.supabase_url and self.supabase_service_key:
            try:
                self.supabase = create_client(self.supabase_url, self.supabase_service_key)
                logger.info("Supabase client initialized successfully")
            except Exception as e:
                logger.error(f"Failed to initialize Supabase client: {str(e)}")
                self.supabase = None
        else:
            logger.error("Supabase credentials not found")
            self.supabase = None
        
        logger.info("VideoGeneratorAgent initialized with LiteLLM configuration")

    def search_youtube_videos(self, query: str, max_results: int = 10) -> List[Dict[str, Any]]:
        """
        Search YouTube for educational videos using the Data API v3.
        
        Args:
            query: Search query string
            max_results: Maximum number of results to return (default: 10)
            
        Returns:
            List of video data dictionaries with metadata and quality scores
        """
        try:
            logger.info(f"Searching YouTube for: {query}")
            
            # Search for videos with educational focus
            search_response = self.youtube.search().list(
                q=query,
                part='id,snippet',
                type='video',
                maxResults=max_results,
                order='relevance',
                videoDuration='medium',  # 4-20 minutes
                videoDefinition='high',
                relevanceLanguage='en',
                safeSearch='strict'
            ).execute()

            video_ids = [item['id']['videoId'] for item in search_response['items']]
            
            if not video_ids:
                logger.warning(f"No videos found for query: {query}")
                return []

            # Get detailed video information
            videos_response = self.youtube.videos().list(
                part='snippet,statistics,contentDetails',
                id=','.join(video_ids)
            ).execute()

            processed_videos = []
            for i, video in enumerate(videos_response['items']):
                try:
                    video_data = self._process_video_data(video, i)
                    if video_data:
                        processed_videos.append(video_data)
                except Exception as e:
                    logger.error(f"Error processing video {video.get('id', 'unknown')}: {str(e)}")
                    continue

            # Sort by quality score
            processed_videos.sort(key=lambda x: x['quality_score'], reverse=True)
            
            logger.info(f"Found {len(processed_videos)} quality educational videos")
            return processed_videos

        except HttpError as e:
            logger.error(f"YouTube API error: {str(e)}")
            return []
        except Exception as e:
            logger.error(f"Unexpected error in YouTube search: {str(e)}")
            return []

    def _process_video_data(self, video: Dict, index: int) -> Optional[Dict[str, Any]]:
        """Process raw YouTube video data into structured format."""
        try:
            snippet = video['snippet']
            statistics = video.get('statistics', {})
            content_details = video.get('contentDetails', {})
            
            # Parse duration (PT4M13S -> 4:13)
            duration = content_details.get('duration', 'PT0S')
            duration_seconds = self._parse_duration(duration)
            
            # Skip very short (< 2 min) or very long (> 1 hour) videos
            if duration_seconds < 120 or duration_seconds > 3600:
                return None
            
            # Get statistics with defaults
            view_count = int(statistics.get('viewCount', 0))
            like_count = int(statistics.get('likeCount', 0))
            comment_count = int(statistics.get('commentCount', 0))
            
            # Calculate quality score
            quality_score = self._calculate_quality_score(
                view_count, like_count, comment_count, duration_seconds
            )
            
            # Get video ID from the video object
            video_id = video['id']
            
            return {
                'index': index,
                'video_id': video_id,
                'title': snippet['title'],
                'description': snippet['description'],
                'channel': snippet['channelTitle'],
                'channel_id': snippet['channelId'],
                'published_at': snippet['publishedAt'],
                'duration': duration,
                'duration_seconds': duration_seconds,
                'view_count': view_count,
                'like_count': like_count,
                'comment_count': comment_count,
                'video_url': f"https://www.youtube.com/watch?v={video_id}",
                'thumbnail_url': snippet['thumbnails'].get('high', {}).get('url', ''),
                'description_preview': snippet['description'][:200] + '...' if len(snippet['description']) > 200 else snippet['description'],
                'quality_score': quality_score
            }
            
        except Exception as e:
            logger.error(f"Error processing video data: {str(e)}")
            return None

    def _parse_duration(self, duration_str: str) -> int:
        """Parse ISO 8601 duration to seconds."""
        pattern = r'PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?'
        match = re.match(pattern, duration_str)
        
        if not match:
            return 0
            
        hours = int(match.group(1) or 0)
        minutes = int(match.group(2) or 0)
        seconds = int(match.group(3) or 0)
        
        return hours * 3600 + minutes * 60 + seconds

    def _calculate_quality_score(self, views: int, likes: int, comments: int, duration: int) -> float:
        """Calculate quality score based on engagement metrics."""
        try:
            # Normalize metrics
            view_score = min(views / 100000, 1.0)  # Cap at 100k views
            
            # Like ratio (likes per view)
            like_ratio = (likes / max(views, 1)) * 100
            like_score = min(like_ratio / 5.0, 1.0)  # Cap at 5% like ratio
            
            # Engagement (comments per view)
            engagement_ratio = (comments / max(views, 1)) * 1000
            engagement_score = min(engagement_ratio / 2.0, 1.0)  # Cap at 0.2% comment ratio
            
            # Duration preference (5-15 minutes is ideal)
            duration_minutes = duration / 60
            if 5 <= duration_minutes <= 15:
                duration_score = 1.0
            elif 2 <= duration_minutes <= 20:
                duration_score = 0.8
            else:
                duration_score = 0.6
            
            # Weighted average
            quality_score = (
                view_score * 0.3 +
                like_score * 0.3 +
                engagement_score * 0.2 +
                duration_score * 0.2
            )
            
            return round(quality_score, 2)
            
        except Exception as e:
            logger.error(f"Error calculating quality score: {str(e)}")
            return 0.5

    def create_educational_video_curator(self) -> Agent:
        """Create the educational video curator agent using modern CrewAI patterns."""
        return Agent(
            role='Educational Video Curator',
            goal='Select the most appropriate educational video from search results that best matches learning objectives and provides high educational value',
            backstory="""You are an expert educational content curator with deep experience in online learning 
            and video-based education. You excel at:
            
            - Evaluating educational content quality and pedagogical effectiveness
            - Matching video content to specific learning objectives and skill gaps
            - Assessing content difficulty levels and appropriateness for learners
            - Identifying credible educational channels and content creators
            - Considering engagement metrics as indicators of content quality
            - Balancing comprehensive coverage with time efficiency
            
            You understand that the best educational videos combine clear explanations, practical examples, 
            and appropriate pacing for the target learning outcome.""",
            verbose=False,  # Disable verbose to reduce callback usage
            memory=False,   # Disable memory to avoid token counting
            allow_delegation=False,
            max_execution_time=300,  # 5 minutes max
            step_callback=None,  # Disable step callbacks
            task_callback=None,  # Disable task callbacks
            llm=create_optimized_chat_llm("gpt-4.1-nano-2025-04-14", temperature=0.3)
        )

    def create_video_selection_task(self, agent: Agent, learning_context: Dict, candidate_videos: List[Dict]) -> Task:
        """Create the video selection task using modern CrewAI patterns."""
        # Prepare condensed video data to avoid token limits
        condensed_videos = []
        for video in candidate_videos:
            # Truncate description to max 200 characters
            description = video.get('description', '')[:200]
            if len(video.get('description', '')) > 200:
                description += '...'
            
            condensed_video = {
                'index': video['index'],
                'video_id': video['video_id'],
                'title': video['title'],
                'description': description,  # Truncated
                'channel': video['channel'],
                'duration_seconds': video['duration_seconds'],
                'view_count': video['view_count'],
                'like_count': video['like_count'],
                'quality_score': video['quality_score']
            }
            condensed_videos.append(condensed_video)
        
        return Task(
            description=f"""
                EDUCATIONAL VIDEO SELECTION TASK:
                
                Select the BEST educational video that matches the learning objective.
                
                LEARNING CONTEXT:
                - Objective: {learning_context.get('learning_objectives', 'Not specified')}
                - Scope: {learning_context.get('scope', 'Not specified')}
                - Key Concepts: {learning_context.get('key_concepts', [])}
                
                CANDIDATE VIDEOS:
                {json.dumps(condensed_videos, indent=2)}
                
                SELECTION CRITERIA:
                1. Content relevance to learning objectives
                2. Educational quality and accuracy
                3. Appropriate difficulty level
                4. Production quality and clarity
                5. Creator credibility
                6. Suitable duration
                7. Good engagement metrics
                
                RETURN FORMAT: Valid JSON only, no explanatory text:
                {{
                    "selected_video_index": <integer_index>,
                    "relevance_score": <0.0_to_1.0>,
                    "reasoning": "<brief_explanation>",
                    "matching_keywords": ["<keyword1>", "<keyword2>"],
                    "educational_value": "<brief_assessment>",
                    "recommended_usage": "<brief_guidance>"
                }}
                """,
            expected_output="""JSON object with selected video analysis:
                {
                    "selected_video_index": 0,
                    "relevance_score": 0.85,
                    "reasoning": "Brief explanation of selection",
                    "matching_keywords": ["keyword1", "keyword2"],
                    "educational_value": "Brief assessment",
                    "recommended_usage": "Brief guidance"
                }""",
            agent=agent
        )

    def generate_video_for_learning_context(self, learning_context: Dict) -> Optional[Dict]:
        """
        Generate video recommendation for a learning context using CrewAI and YouTube API.
        
        Args:
            learning_context: Dictionary containing learning node information
            
        Returns:
            Dictionary with selected video information or None if failed
        """
        try:
            # Generate search query from learning context
            search_query = self._generate_search_query(learning_context)
            logger.info(f"Generated search query: {search_query}")
            
            # Search for candidate videos (reduced to 5 to avoid token limits)
            candidate_videos = self.search_youtube_videos(search_query, max_results=5)
            
            if not candidate_videos:
                logger.warning("No candidate videos found")
                return None
            
            logger.info(f"Found {len(candidate_videos)} candidate videos")
            
            # Use CrewAI for intelligent video selection
            logger.info("Using CrewAI for intelligent video selection")
            return self._crew_video_selection(learning_context, candidate_videos, search_query)
            
        except Exception as e:
            logger.error(f"Error in video generation: {str(e)}")
            return None
    
    def _crew_video_selection(self, learning_context: Dict, candidate_videos: List[Dict], search_query: str) -> Optional[Dict]:
        """Use direct OpenAI API for intelligent video selection"""
        try:
            # Disable token callbacks
            disable_token_callbacks()
            
            # Create optimized LLM instance
            from ..utils.llm_utils import create_optimized_chat_llm
            llm = create_optimized_chat_llm("gpt-4.1-nano-2025-04-14", temperature=0.3)
            
            # Build selection prompt
            prompt = self._build_video_selection_prompt(learning_context, candidate_videos)
            
            # Execute direct API call
            logger.info("Starting direct OpenAI video selection...")
            try:
                response = llm.invoke(prompt)
                result_text = response.content if hasattr(response, 'content') else str(response)
                
                if not result_text:
                    logger.error("OpenAI returned empty result")
                    return None
                
                # Process the result
                selection_data = self._parse_selection_result(result_text)
                if selection_data and 'selected_video_index' in selection_data:
                    selected_index = selection_data['selected_video_index']
                    if 0 <= selected_index < len(candidate_videos):
                        selected_video = candidate_videos[selected_index]
                        
                        # Combine video data with selection analysis
                        return {
                            **selected_video,
                            'search_query': search_query,
                            'relevance_score': selection_data.get('relevance_score', 0.8),
                            'selection_reasoning': selection_data.get('reasoning', 'Selected using AI analysis'),
                            'matching_keywords': selection_data.get('matching_keywords', []),
                            'educational_value': selection_data.get('educational_value', ''),
                            'recommended_usage': selection_data.get('recommended_usage', ''),
                            'generated_by': 'video_generator_agent'
                        }
                
            except Exception as api_error:
                logger.error(f"OpenAI API error: {str(api_error)}")
                raise api_error
            
            logger.error("Failed to process video selection result")
            return None
            
        except Exception as e:
            logger.error(f"Error in video selection: {str(e)}")
            raise

    def _build_video_selection_prompt(self, learning_context: Dict, candidate_videos: List[Dict]) -> str:
        """Build a prompt for video selection"""
        # Prepare condensed video data
        condensed_videos = []
        for i, video in enumerate(candidate_videos):
            description = video.get('description', '')[:200]
            if len(video.get('description', '')) > 200:
                description += '...'
            
            condensed_video = {
                'index': i,
                'video_id': video['video_id'],
                'title': video['title'],
                'description': description,
                'channel': video['channel'],
                'duration_seconds': video['duration_seconds'],
                'view_count': video['view_count'],
                'like_count': video['like_count'],
                'quality_score': video['quality_score']
            }
            condensed_videos.append(condensed_video)
        
        return f"""You are an expert educational content curator. Select the BEST educational video from the candidates.

**Learning Context:**
- Objectives: {learning_context.get('learning_objectives', 'Not specified')}
- Scope: {learning_context.get('scope', 'Not specified')}
- Key Concepts: {learning_context.get('key_concepts', [])}

**Candidate Videos:**
{json.dumps(condensed_videos, indent=2)}

**Selection Criteria:**
1. Content relevance to learning objectives
2. Educational quality and accuracy
3. Appropriate difficulty level
4. Production quality and clarity
5. Creator credibility
6. Suitable duration
7. Good engagement metrics

**IMPORTANT**: Return ONLY a valid JSON object:

{{
    "selected_video_index": 0,
    "relevance_score": 0.85,
    "reasoning": "Brief explanation of selection",
    "matching_keywords": ["keyword1", "keyword2"],
    "educational_value": "Brief assessment",
    "recommended_usage": "Brief guidance"
}}

Select the most educationally valuable video that best matches the learning objectives."""

    def _generate_search_query(self, learning_context: Dict) -> str:
        """Generate optimized search query from learning context."""
        try:
            # Extract key components
            scope = learning_context.get('scope', '')
            key_concepts = learning_context.get('key_concepts', [])
            learning_objectives = learning_context.get('learning_objectives', [])
            
            # Build search terms
            search_terms = []
            
            # Add scope
            if scope:
                search_terms.append(scope)
            
            # Add key concepts
            if key_concepts:
                search_terms.extend(key_concepts[:3])  # Limit to top 3 concepts
            
            # Add learning objectives (simplified)
            if learning_objectives:
                # Extract action words and key topics from objectives
                for objective in learning_objectives[:2]:  # Limit to 2 objectives
                    if isinstance(objective, str):
                        # Extract key terms (skip common words)
                        words = objective.lower().split()
                        key_words = [w for w in words if len(w) > 3 and w not in ['with', 'using', 'how', 'the', 'and', 'for']]
                        search_terms.extend(key_words[:2])  # Max 2 words per objective
            
            # Join and clean up
            query = ' '.join(search_terms[:8])  # Limit total terms
            
            # Add educational focus
            query += ' tutorial learn'
            
            return query.strip()
            
        except Exception as e:
            logger.error(f"Error generating search query: {str(e)}")
            return "programming tutorial"

    def _parse_selection_result(self, result_str: str) -> Optional[Dict]:
        """Parse the crew result into structured data."""
        try:
            # Convert to string if needed
            result_str = str(result_str)
            
            # Try to find JSON content
            json_match = re.search(r'\{.*\}', result_str, re.DOTALL)
            if json_match:
                json_str = json_match.group(0)
                return json.loads(json_str)
            
            logger.error(f"No valid JSON found in result: {result_str[:200]}...")
            return None
            
        except json.JSONDecodeError as e:
            logger.error(f"JSON parsing error: {str(e)}")
            return None
        except Exception as e:
            logger.error(f"Error parsing selection result: {str(e)}")
            return None

    def save_video_resource(self, node_id: str, video_data: Dict, search_query: str) -> bool:
        """
        Save video resource to Supabase path_resource_video table.
        
        Args:
            node_id: Learning path node ID
            video_data: Selected video data
            search_query: Original search query used
            
        Returns:
            True if successful, False otherwise
        """
        if not self.supabase:
            logger.error("Supabase client not available")
            return False
            
        try:
            # Prepare video data for database
            video_record = {
                'node_id': node_id,
                'youtube_video_id': video_data['video_id'],
                'video_title': video_data['title'],
                'video_description': video_data['description'],
                'channel_title': video_data['channel'],
                'channel_id': video_data['channel_id'],
                'published_at': video_data['published_at'],
                'duration': video_data['duration'],
                'view_count': video_data['view_count'],
                'like_count': video_data['like_count'],
                'comment_count': video_data['comment_count'],
                'video_url': video_data['video_url'],
                'thumbnail_url': video_data['thumbnail_url'],
                'search_query': search_query,
                'relevance_score': str(video_data.get('relevance_score', 0.8)),
                'matching_keywords': video_data.get('matching_keywords', []),
                'generated_by': 'video_generator_agent',
                'selection_reasoning': video_data.get('selection_reasoning', ''),
                'quality_score': str(video_data.get('quality_score', 0.5)),
                'is_educational': True,
                'language': 'en'
            }
            
            # Insert into database
            result = self.supabase.table('path_resource_video').insert(video_record).execute()
            
            if result.data:
                logger.info(f"Successfully saved video resource for node {node_id}")
                return True
            else:
                logger.error(f"Failed to save video resource: {result}")
                return False
                
        except Exception as e:
            logger.error(f"Error saving video resource: {str(e)}")
            return False

    def get_node_context(self, node_id: str) -> Optional[Dict]:
        """Get learning node context from database."""
        if not self.supabase:
            logger.error("Supabase client not available")
            return None
            
        try:
            # Get node data
            result = self.supabase.table('learning_path_nodes').select('*').eq('id', node_id).execute()
            
            if not result.data:
                logger.error(f"Node {node_id} not found")
                return None
                
            return result.data[0]
            
        except Exception as e:
            logger.error(f"Error fetching node context: {str(e)}")
            return None

    def process_video_node(self, node_id: str) -> Dict:
        """
        Process a learning node to generate video content.
        
        Args:
            node_id: Learning path node ID
            
        Returns:
            Dictionary with processing result
        """
        try:
            logger.info(f"Processing video generation for node: {node_id}")
            
            # Get node context
            logger.info(f"Fetching node context for {node_id}")
            node_context = self.get_node_context(node_id)
            if not node_context:
                logger.error(f"Node context not found for {node_id}")
                return {"success": False, "error": "Node not found"}
            
            logger.info(f"Node context retrieved: {node_context.get('scope', 'No scope')}")
            
            # Generate video recommendation
            logger.info(f"Generating video recommendation for node {node_id}")
            video_data = self.generate_video_for_learning_context(node_context)
            
            if not video_data:
                logger.error(f"No suitable video found for node {node_id}")
                return {"success": False, "error": "No suitable video found"}
            
            logger.info(f"Video found: {video_data.get('title', 'Unknown title')}")
            
            # Save the selected video
            logger.info(f"Saving video resource for node {node_id}")
            success = self.save_video_resource(
                node_id, 
                video_data, 
                video_data.get('search_query', '')
            )
            
            if success:
                logger.info(f"Successfully processed video for node {node_id}")
                return {
                    "success": True,
                    "video_id": video_data['video_id'],
                    "video_title": video_data['title'],
                    "video_url": video_data['video_url'],
                    "relevance_score": video_data.get('relevance_score', 0.0),
                    "reasoning": video_data.get('selection_reasoning', '')
                }
            else:
                logger.error(f"Failed to save video resource for node {node_id}")
                return {"success": False, "error": "Failed to save video resource"}
                
        except Exception as e:
            logger.error(f"Error processing video node {node_id}: {str(e)}")
            return {"success": False, "error": str(e)}


def generate_video_for_node(node_id: str) -> Dict:
    """
    Standalone function to generate video for a learning node.
    
    Args:
        node_id: Learning path node ID
        
    Returns:
        Dictionary with generation result
    """
    try:
        agent = VideoGeneratorAgent()
        return agent.process_video_node(node_id)
    except Exception as e:
        logger.error(f"Error in generate_video_for_node: {str(e)}")
        return {"success": False, "error": str(e)}

if __name__ == "__main__":
    # Test the agent with a sample node ID
    # This would be called from the main application
    pass 
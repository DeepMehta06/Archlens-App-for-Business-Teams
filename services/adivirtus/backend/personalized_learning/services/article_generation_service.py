"""
Article Generation Service for Personalized Learning Paths

This service integrates the Article Scraper Agent with Django and Supabase
to find, validate, and store high-quality educational articles for learning nodes.
"""

import json
import logging
import time
from typing import Dict, List, Optional
from django.conf import settings
from supabase import create_client, Client
from ..agents.article_scraper_agent import ArticleScraperAgent

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ArticleGenerationService:
    """Service for generating and managing article resources for learning paths"""
    
    def __init__(self):
        # Initialize Supabase client
        self.supabase: Client = create_client(
            settings.SUPABASE_URL,
            settings.SUPABASE_SERVICE_KEY
        )
        
        # Initialize the article scraper agent
        self.article_agent = ArticleScraperAgent()
    
    def generate_article_for_node(self, user_id: str, node_id: str, learning_context: Dict) -> Dict:
        """
        Generate article resources for a specific learning node
        
        Args:
            user_id: UUID of the user
            node_id: UUID of the learning path node
            learning_context: Dictionary containing learning context information
            
        Returns:
            Dictionary with generation results and metadata
        """
        try:
            # Validate user access to the node
            if not self._validate_user_node_access(user_id, node_id):
                return {
                    "success": False,
                    "error": "User does not have access to this node",
                    "node_id": node_id
                }
            
            # Update node status to generating
            self._update_node_status(node_id, 'generating')
            
            # Generate articles using the agent
            logger.info(f"Starting article generation for node {node_id}")
            start_time = time.time()
            
            agent_result = self.article_agent.find_articles(learning_context)
            
            generation_time = time.time() - start_time
            logger.info(f"Article generation completed in {generation_time:.2f} seconds")
            
            if not agent_result.get('success', False):
                # Update node status to failed
                self._update_node_status(node_id, 'failed')
                return {
                    "success": False,
                    "error": agent_result.get('error', 'Article generation failed'),
                    "node_id": node_id
                }
            
            # Process and store the articles
            articles = agent_result.get('articles', [])
            if not articles:
                self._update_node_status(node_id, 'failed')
                return {
                    "success": False,
                    "error": "No suitable articles found",
                    "node_id": node_id
                }
            
            # Select the best article (highest credibility score)
            best_article = max(articles, key=lambda x: x.get('credibility_score', 0))
            
            # Prepare article data for storage
            article_data = {
                'node_id': node_id,
                'user_id': user_id,
                'article_title': best_article.get('title', 'Educational Article'),
                'article_url': best_article.get('url', ''),
                'article_content': {
                    'summary': best_article.get('content_summary', ''),
                    'key_topics': best_article.get('key_topics', []),
                    'all_articles': articles  # Store all found articles for reference
                },
                'source_domain': best_article.get('source_domain', ''),
                'source_credibility_score': best_article.get('credibility_score', 0.0),
                'article_type': best_article.get('article_type', 'guide'),
                'difficulty_level': learning_context.get('difficulty', 'intermediate'),
                'estimated_read_time': best_article.get('estimated_read_time', 5),
                'scraped_at': best_article.get('scraped_at'),
                'scraping_method': 'intelligent',
                'content_quality_score': agent_result.get('quality_score', 0.0),
                'generation_parameters': {
                    'scope': learning_context.get('scope', ''),
                    'skill_type': learning_context.get('skill_type', 'technical_skills'),
                    'learning_objectives': learning_context.get('learning_objectives', []),
                    'search_terms': learning_context.get('key_concepts', [])
                },
                'generation_status': 'ready',
                'generation_stats': {
                    'total_articles_found': len(articles),
                    'generation_time_seconds': generation_time,
                    'average_credibility_score': agent_result.get('quality_score', 0.0),
                    'sources_used': list(set(a.get('source_domain', '') for a in articles))
                }
            }
            
            # Store the article in the database
            result = self.supabase.table('path_resource_article').insert(article_data).execute()
            
            if result.data:
                # Update node status to ready
                self._update_node_status(node_id, 'ready')
                
                logger.info(f"Article resource created successfully for node {node_id}")
                return {
                    "success": True,
                    "article_id": result.data[0]['id'],
                    "node_id": node_id,
                    "article_title": best_article.get('title'),
                    "article_url": best_article.get('url'),
                    "credibility_score": best_article.get('credibility_score'),
                    "quality_score": agent_result.get('quality_score'),
                    "generation_time": generation_time,
                    "total_articles_found": len(articles)
                }
            else:
                self._update_node_status(node_id, 'failed')
                return {
                    "success": False,
                    "error": "Failed to store article in database",
                    "node_id": node_id
                }
                
        except Exception as e:
            logger.error(f"Error in article generation for node {node_id}: {str(e)}")
            self._update_node_status(node_id, 'failed')
            return {
                "success": False,
                "error": str(e),
                "node_id": node_id
            }
    
    def regenerate_article_for_node(self, user_id: str, node_id: str, learning_context: Dict) -> Dict:
        """
        Regenerate article resources for a node (replaces existing article)
        
        Args:
            user_id: UUID of the user
            node_id: UUID of the learning path node
            learning_context: Dictionary containing learning context information
            
        Returns:
            Dictionary with regeneration results
        """
        try:
            # Delete existing article resource
            self.supabase.table('path_resource_article').delete().eq('node_id', node_id).eq('user_id', user_id).execute()
            
            # Generate new article
            return self.generate_article_for_node(user_id, node_id, learning_context)
            
        except Exception as e:
            logger.error(f"Error regenerating article for node {node_id}: {str(e)}")
            return {
                "success": False,
                "error": str(e),
                "node_id": node_id
            }
    
    def get_article_resource(self, user_id: str, node_id: str) -> Optional[Dict]:
        """
        Get the article resource for a specific node
        
        Args:
            user_id: UUID of the user
            node_id: UUID of the learning path node
            
        Returns:
            Article resource data or None if not found
        """
        try:
            result = self.supabase.table('path_resource_article').select('*').eq('node_id', node_id).eq('user_id', user_id).execute()
            
            if result.data:
                return result.data[0]
            return None
            
        except Exception as e:
            logger.error(f"Error getting article resource for node {node_id}: {str(e)}")
            return None
    
    def get_articles_by_credibility(self, user_id: str, min_credibility: float = 0.8, limit: int = 10) -> List[Dict]:
        """
        Get high-credibility articles for a user
        
        Args:
            user_id: UUID of the user
            min_credibility: Minimum credibility score threshold
            limit: Maximum number of articles to return
            
        Returns:
            List of high-credibility article resources
        """
        try:
            result = self.supabase.table('path_resource_article').select('*').eq('user_id', user_id).gte('source_credibility_score', min_credibility).order('source_credibility_score', desc=True).limit(limit).execute()
            
            return result.data if result.data else []
            
        except Exception as e:
            logger.error(f"Error getting high-credibility articles for user {user_id}: {str(e)}")
            return []
    
    def bulk_generate_articles(self, user_id: str, node_contexts: List[Dict]) -> Dict:
        """
        Generate articles for multiple nodes in bulk
        
        Args:
            user_id: UUID of the user
            node_contexts: List of dictionaries containing node_id and learning_context
            
        Returns:
            Dictionary with bulk generation results
        """
        results = {
            "success": True,
            "total_nodes": len(node_contexts),
            "successful_generations": 0,
            "failed_generations": 0,
            "results": []
        }
        
        for node_context in node_contexts:
            node_id = node_context.get('node_id')
            learning_context = node_context.get('learning_context', {})
            
            result = self.generate_article_for_node(user_id, node_id, learning_context)
            results["results"].append(result)
            
            if result.get('success', False):
                results["successful_generations"] += 1
            else:
                results["failed_generations"] += 1
        
        # Update overall success based on results
        if results["failed_generations"] == results["total_nodes"]:
            results["success"] = False
        
        return results
    
    def get_generation_statistics(self, user_id: str) -> Dict:
        """
        Get article generation statistics for a user
        
        Args:
            user_id: UUID of the user
            
        Returns:
            Dictionary with generation statistics
        """
        try:
            # Get all articles for the user
            result = self.supabase.table('path_resource_article').select('*').eq('user_id', user_id).execute()
            
            if not result.data:
                return {
                    "total_articles": 0,
                    "average_credibility": 0.0,
                    "average_quality": 0.0,
                    "source_distribution": {},
                    "article_types": {}
                }
            
            articles = result.data
            total_articles = len(articles)
            
            # Calculate statistics
            credibility_scores = [a.get('source_credibility_score', 0) for a in articles]
            quality_scores = [a.get('content_quality_score', 0) for a in articles]
            
            avg_credibility = sum(credibility_scores) / total_articles if credibility_scores else 0
            avg_quality = sum(quality_scores) / total_articles if quality_scores else 0
            
            # Source distribution
            source_dist = {}
            for article in articles:
                domain = article.get('source_domain', 'unknown')
                source_dist[domain] = source_dist.get(domain, 0) + 1
            
            # Article type distribution
            type_dist = {}
            for article in articles:
                article_type = article.get('article_type', 'unknown')
                type_dist[article_type] = type_dist.get(article_type, 0) + 1
            
            return {
                "total_articles": total_articles,
                "average_credibility": round(avg_credibility, 3),
                "average_quality": round(avg_quality, 3),
                "source_distribution": source_dist,
                "article_types": type_dist,
                "high_credibility_count": len([s for s in credibility_scores if s >= 0.8]),
                "roadmap_sh_count": source_dist.get('roadmap.sh', 0)
            }
            
        except Exception as e:
            logger.error(f"Error getting generation statistics for user {user_id}: {str(e)}")
            return {
                "error": str(e),
                "total_articles": 0
            }
    
    def _validate_user_node_access(self, user_id: str, node_id: str) -> bool:
        """Validate that the user has access to the specified node"""
        try:
            # Check if the node exists and belongs to a path owned by the user
            result = self.supabase.table('learning_path_nodes').select('path_id').eq('id', node_id).execute()
            
            if not result.data:
                return False
            
            path_id = result.data[0]['path_id']
            
            # Check if the path belongs to the user
            path_result = self.supabase.table('learning_path_metadata').select('id').eq('id', path_id).eq('user_id', user_id).execute()
            
            return bool(path_result.data)
            
        except Exception as e:
            logger.error(f"Error validating user node access: {str(e)}")
            return False
    
    def _update_node_status(self, node_id: str, status: str):
        """Update the status of a learning path node"""
        try:
            self.supabase.table('learning_path_nodes').update({'status': status}).eq('id', node_id).execute()
        except Exception as e:
            logger.error(f"Error updating node status: {str(e)}")


# Example usage and testing
if __name__ == "__main__":
    # Test the service
    service = ArticleGenerationService()
    
    # Test context
    test_context = {
        "scope": "JavaScript fundamentals and ES6 features",
        "description": "Learn core JavaScript concepts and modern ES6+ syntax",
        "skill_type": "technical_skills",
        "difficulty": "intermediate",
        "learning_objectives": [
            "Understand JavaScript data types and variables",
            "Master arrow functions and destructuring",
            "Learn about promises and async/await"
        ],
        "key_concepts": ["javascript", "es6", "functions", "promises"]
    }
    
    # Note: Replace with actual user_id and node_id for testing
    # result = service.generate_article_for_node("user-uuid", "node-uuid", test_context)
    # print(json.dumps(result, indent=2)) 
"""
Article Scraper Agent for finding high-quality educational articles
"""

import json
import logging
import re
import time
from typing import Dict, List, Optional
from urllib.parse import urlparse
import requests
from bs4 import BeautifulSoup
from crewai import Agent, Task, Crew
from crewai_tools import tool

# Import LiteLLM utilities
from ..utils.llm_utils import create_optimized_chat_llm, disable_token_callbacks

logger = logging.getLogger(__name__)





class CredibleSourceValidator:
    """Validates credibility of educational sources"""
    
    TRUSTED_DOMAINS = {
        'roadmap.sh': 0.95,
        'developer.mozilla.org': 0.95,
        'docs.python.org': 0.95,
        'reactjs.org': 0.90,
        'vuejs.org': 0.90,
        'angular.io': 0.90,
        'nodejs.org': 0.90,
        'djangoproject.com': 0.90,
        'kubernetes.io': 0.90,
        'docker.com': 0.85,
        'aws.amazon.com': 0.85,
        'github.com': 0.80,
        'stackoverflow.com': 0.75,
        'medium.com': 0.60,
        'dev.to': 0.65,
        'freecodecamp.org': 0.85,
    }
    
    @classmethod
    def get_domain_score(cls, url: str) -> float:
        """Get credibility score for a domain"""
        domain = urlparse(url).netloc.lower().replace('www.', '')
        return cls.TRUSTED_DOMAINS.get(domain, 0.3)


class RoadmapShScraper:
    """Specialized scraper for roadmap.sh"""
    
    BASE_URL = "https://roadmap.sh"
    
    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (compatible; Educational Content Bot)'
        })
    
    def search_roadmap_content(self, skill: str, skill_type: str) -> List[Dict]:
        """Search for relevant roadmap content"""
        results = []
        
        try:
            roadmap_urls = self._find_relevant_roadmaps(skill)
            
            for url in roadmap_urls:
                content = self._scrape_roadmap_page(url)
                if content:
                    results.append(content)
                time.sleep(1)  # Rate limiting
                
        except Exception as e:
            logger.error(f"Error searching roadmap.sh: {e}")
        
        return results
    
    def _find_relevant_roadmaps(self, skill: str) -> List[str]:
        """Find relevant roadmap URLs"""
        skill_mappings = {
            'javascript': ['javascript', 'frontend'],
            'python': ['python', 'backend'],
            'react': ['react', 'frontend'],
            'nodejs': ['nodejs', 'backend'],
            'docker': ['docker', 'devops'],
            'git': ['git-github'],
        }
        
        skill_lower = skill.lower()
        paths = skill_mappings.get(skill_lower, [skill_lower])
        
        return [f"{self.BASE_URL}/{path}" for path in paths]
    
    def _scrape_roadmap_page(self, url: str) -> Optional[Dict]:
        """Scrape content from roadmap page"""
        try:
            response = self.session.get(url, timeout=10)
            response.raise_for_status()
            
            soup = BeautifulSoup(response.content, 'html.parser')
            title = soup.find('h1') or soup.find('title')
            title_text = title.get_text().strip() if title else "Roadmap Guide"
            
            return {
                'title': title_text,
                'url': url,
                'source_domain': 'roadmap.sh',
                'credibility_score': 0.95,
                'article_type': 'guide',
                'estimated_read_time': 10,
                'scraped_at': time.time()
            }
            
        except Exception as e:
            logger.error(f"Error scraping {url}: {e}")
            return None


@tool("web_search_educational_content")
def web_search_educational_content(query: str, skill_type: str = "technical_skills") -> str:
    """
    Search for high-quality educational articles from credible sources like roadmap.sh
    
    Args:
        query: The skill or topic to search for
        skill_type: Type of skill (technical_skills, soft_skills, etc.)
    
    Returns:
        JSON string with found articles and their metadata
    """
    try:
        scraper = RoadmapShScraper()
        results = scraper.search_roadmap_content(query, skill_type)
        
        # Add fallback results if nothing found
        if not results:
            # Create more intelligent fallback URLs
            clean_query = query.lower().replace(' ', '-').replace('&', 'and').replace('+', 'plus')
            # Map common skills to actual roadmap paths
            skill_map = {
                'javascript': 'javascript',
                'python': 'python', 
                'react': 'react',
                'nodejs': 'nodejs',
                'docker': 'docker',
                'git': 'git-github'
            }
            
            # Extract key skill from query
            main_skill = None
            for skill in skill_map.keys():
                if skill in query.lower():
                    main_skill = skill_map[skill]
                    break
            
            if main_skill:
                url = f"https://roadmap.sh/{main_skill}"
                title = f"{main_skill.title()} Developer Roadmap"
            else:
                url = "https://roadmap.sh/guides"
                title = f"{query.title()} Learning Resources"
            
            results = [{
                'title': title,
                'url': url,
                'source_domain': 'roadmap.sh',
                'credibility_score': 0.95,
                'article_type': 'guide',
                'estimated_read_time': 10,
                'scraped_at': time.time()
            }]
        
        return json.dumps(results[:5], indent=2)
        
    except Exception as e:
        logger.error(f"Error in web search: {e}")
        return json.dumps({"error": str(e)})


class ArticleScraperAgent:
    """Main agent for article scraping"""
    
    def __init__(self):
        # Disable token callbacks before initialization
        disable_token_callbacks()
        
        # Use LiteLLM optimized ChatOpenAI instance
        self.llm = create_optimized_chat_llm("gpt-4.1-nano-2025-04-14", temperature=0.1)
        
        self.agent = Agent(
            role="Educational Content Curator",
            goal="Find high-quality educational articles from credible sources",
            backstory="""You are an expert educational content curator specializing 
            in finding credible, well-structured learning resources. You prioritize 
            sources like roadmap.sh, official documentation, and established platforms.""",
            tools=[web_search_educational_content],
            llm=self.llm,
            verbose=False,  # Disable verbose to reduce callback usage
            memory=False,   # Disable memory to avoid token counting
            max_execution_time=300,  # 5 minutes max
            step_callback=None,  # Disable step callbacks
            task_callback=None   # Disable task callbacks
        )
        
        logger.info("ArticleScraperAgent initialized with LiteLLM configuration")
    
    def find_articles(self, context: Dict) -> Dict:
        """Find relevant articles for learning context"""
        try:
            # Additional callback disabling before crew creation
            disable_token_callbacks()
            
            # Create the search task
            task = Task(
                description=f"""Find high-quality educational articles for learning about: {context.get('scope', 'Unknown topic')}
                
                Context:
                - Skill Type: {context.get('skill_type', 'technical_skills')}
                - Difficulty: {context.get('difficulty', 'intermediate')}
                - Learning Objectives: {context.get('learning_objectives', [])}
                - Key Concepts: {context.get('key_concepts', [])}
                
                Requirements:
                1. Search for articles from credible educational sources
                2. Prioritize official documentation and established platforms
                3. Ensure content matches the difficulty level
                4. Find articles that cover the key concepts
                5. Return the top 3-5 most relevant articles
                
                Return the results as a JSON array of articles with their metadata.""",
                expected_output="JSON array of article objects with title, url, source_domain, credibility_score, and other metadata",
                agent=self.agent
            )
            
            # Create and execute crew
            crew = Crew(
                agents=[self.agent],
                tasks=[task],
                verbose=False,  # Disable verbose to reduce callback usage
                memory=False,   # Disable memory to avoid token counting
                max_rpm=10,     # Limit RPM to avoid rate limiting
                step_callback=None,  # Disable step callbacks
                task_callback=None   # Disable task callbacks
            )
            
            # Execute the crew
            result = crew.kickoff()
            
            # Parse the result
            parsed_result = self._parse_result(str(result), context)
            
            return {
                'success': True,
                'articles': parsed_result.get('articles', []),
                'metadata': parsed_result.get('metadata', {})
            }
            
        except Exception as e:
            logger.error(f"Error in article search: {str(e)}")
            return {
                'success': False,
                'error': str(e),
                'articles': self._create_fallback_articles(context)
            }
    
    def _parse_result(self, result: str, context: Dict) -> Dict:
        """Parse agent result"""
        try:
            # Try to extract JSON
            json_match = re.search(r'\[.*\]', result, re.DOTALL)
            if json_match:
                articles = json.loads(json_match.group())
            else:
                articles = self._create_fallback_articles(context)
            
            # Validate articles
            validated = []
            for article in articles:
                if article.get('title') and article.get('url'):
                    credibility = CredibleSourceValidator.get_domain_score(article['url'])
                    if credibility >= 0.5:
                        article['credibility_score'] = credibility
                        validated.append(article)
            
            quality_score = sum(a.get('credibility_score', 0) for a in validated) / len(validated) if validated else 0
            
            return {
                "success": True,
                "articles": validated,
                "quality_score": quality_score,
                "total_articles": len(validated)
            }
            
        except Exception as e:
            logger.error(f"Error parsing result: {e}")
            return self._create_fallback_response(context)
    
    def _create_fallback_articles(self, context: Dict) -> List[Dict]:
        """Create fallback articles"""
        scope = context.get('scope', 'programming')
        
        if 'javascript' in scope.lower():
            return [{
                'title': 'JavaScript Developer Roadmap',
                'url': 'https://roadmap.sh/javascript',
                'article_type': 'roadmap',
                'estimated_read_time': 10
            }]
        elif 'python' in scope.lower():
            return [{
                'title': 'Python Developer Roadmap',
                'url': 'https://roadmap.sh/python',
                'article_type': 'roadmap',
                'estimated_read_time': 12
            }]
        
        return [{
            'title': f"{scope.title()} Learning Guide",
            'url': f"https://roadmap.sh/guides",
            'article_type': 'guide',
            'estimated_read_time': 8
        }]
    
    def _create_fallback_response(self, context: Dict) -> Dict:
        """Create fallback response"""
        return {
            "success": False,
            "error": "Failed to parse articles",
            "articles": self._create_fallback_articles(context),
            "quality_score": 0.7
        } 
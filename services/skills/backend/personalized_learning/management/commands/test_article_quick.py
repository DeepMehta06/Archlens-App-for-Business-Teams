"""
Quick test command for Article Scraper Agent - faster testing without verbose output
"""

import json
import time
from django.core.management.base import BaseCommand
from personalized_learning.agents.article_scraper_agent import ArticleScraperAgent


class Command(BaseCommand):
    help = 'Quick test of Article Scraper Agent (non-verbose)'
    
    def add_arguments(self, parser):
        parser.add_argument(
            '--skill',
            type=str,
            default='javascript',
            help='Skill to test (default: javascript)'
        )
        parser.add_argument(
            '--difficulty',
            type=str,
            default='intermediate',
            choices=['beginner', 'intermediate', 'advanced'],
            help='Difficulty level (default: intermediate)'
        )
    
    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('🚀 Quick Article Scraper Test'))
        
        skill = options['skill']
        difficulty = options['difficulty']
        
        # Create test context
        context = {
            "scope": f"{skill.title()} fundamentals and best practices",
            "description": f"Learn {skill} concepts and practical implementation",
            "skill_type": "technical_skills",
            "difficulty": difficulty,
            "learning_objectives": [
                f"Understand {skill} core concepts",
                f"Learn {skill} best practices",
                f"Master practical {skill} implementation"
            ],
            "key_concepts": [skill, "fundamentals", "best-practices"]
        }
        
        self.stdout.write(f'🔍 Testing: {skill} ({difficulty})')
        
        try:
            # Test the agent (with reduced verbosity)
            agent = ArticleScraperAgent()
            # Temporarily reduce verbosity
            agent.agent.verbose = False
            
            start_time = time.time()
            result = agent.find_articles(context)
            end_time = time.time()
            
            self.stdout.write(f'⏱️  Time: {end_time - start_time:.2f}s')
            
            if result.get('success', False):
                articles = result.get('articles', [])
                quality_score = result.get('quality_score', 0)
                
                self.stdout.write(self.style.SUCCESS(f'✅ Found {len(articles)} articles'))
                self.stdout.write(f'📊 Quality: {quality_score:.3f}')
                
                for i, article in enumerate(articles, 1):
                    title = article.get('title', 'Unknown')[:50] + '...' if len(article.get('title', '')) > 50 else article.get('title', 'Unknown')
                    url = article.get('url', 'No URL')
                    credibility = article.get('credibility_score', 0)
                    domain = article.get('source_domain', 'Unknown')
                    
                    self.stdout.write(f'  📄 {i}. {title}')
                    self.stdout.write(f'     🔗 {url}')
                    self.stdout.write(f'     ⭐ {domain} ({credibility:.3f})')
            else:
                error = result.get('error', 'Unknown error')
                self.stdout.write(self.style.ERROR(f'❌ Failed: {error}'))
                
                # Show fallback if available
                articles = result.get('articles', [])
                if articles:
                    self.stdout.write(f'📋 Fallback: {len(articles)} articles')
            
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'💥 Error: {str(e)}'))
        
        self.stdout.write(self.style.SUCCESS('\n🎯 Quick test completed!')) 
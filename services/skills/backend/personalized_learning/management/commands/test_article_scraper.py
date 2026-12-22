"""
Django management command to test the Article Scraper Agent
"""

import json
import time
from django.core.management.base import BaseCommand
from django.conf import settings
from personalized_learning.agents.article_scraper_agent import ArticleScraperAgent
from personalized_learning.services.article_generation_service import ArticleGenerationService


class Command(BaseCommand):
    help = 'Test the Article Scraper Agent with various learning contexts'
    
    def add_arguments(self, parser):
        parser.add_argument(
            '--skill',
            type=str,
            default='javascript',
            help='Skill to search articles for (default: javascript)'
        )
        parser.add_argument(
            '--difficulty',
            type=str,
            default='intermediate',
            choices=['beginner', 'intermediate', 'advanced'],
            help='Difficulty level (default: intermediate)'
        )
        parser.add_argument(
            '--service-test',
            action='store_true',
            help='Test the full article generation service (requires user_id and node_id)'
        )
        parser.add_argument(
            '--user-id',
            type=str,
            help='User ID for service testing'
        )
        parser.add_argument(
            '--node-id',
            type=str,
            help='Node ID for service testing'
        )
        parser.add_argument(
            '--verbose',
            action='store_true',
            help='Enable verbose output'
        )
    
    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('🔍 Testing Article Scraper Agent'))
        
        skill = options['skill']
        difficulty = options['difficulty']
        verbose = options['verbose']
        
        # Create test learning contexts
        test_contexts = self.create_test_contexts(skill, difficulty)
        
        if options['service_test']:
            self.test_article_service(options, test_contexts[0])
        else:
            self.test_article_agent(test_contexts, verbose)
    
    def create_test_contexts(self, skill, difficulty):
        """Create test learning contexts for different skills"""
        
        base_contexts = {
            'javascript': {
                "scope": "JavaScript fundamentals and modern ES6+ features",
                "description": "Learn core JavaScript concepts including variables, functions, async programming, and modern syntax",
                "skill_type": "technical_skills",
                "difficulty": difficulty,
                "learning_objectives": [
                    "Understand JavaScript data types and variables",
                    "Master functions and arrow functions",
                    "Learn about promises and async/await",
                    "Understand destructuring and spread operator"
                ],
                "key_concepts": ["javascript", "es6", "functions", "promises", "async"]
            },
            'python': {
                "scope": "Python programming fundamentals and best practices",
                "description": "Learn Python syntax, data structures, and object-oriented programming",
                "skill_type": "technical_skills", 
                "difficulty": difficulty,
                "learning_objectives": [
                    "Understand Python syntax and data types",
                    "Learn about functions and modules",
                    "Master object-oriented programming",
                    "Understand exception handling"
                ],
                "key_concepts": ["python", "programming", "oop", "functions"]
            },
            'react': {
                "scope": "React.js component development and state management",
                "description": "Learn React fundamentals including components, hooks, and state management",
                "skill_type": "technical_skills",
                "difficulty": difficulty,
                "learning_objectives": [
                    "Understand React components and JSX",
                    "Learn about hooks and state management",
                    "Master component lifecycle",
                    "Understand props and event handling"
                ],
                "key_concepts": ["react", "components", "hooks", "jsx", "state"]
            },
            'docker': {
                "scope": "Docker containerization and deployment",
                "description": "Learn Docker fundamentals for application containerization",
                "skill_type": "technical_skills",
                "difficulty": difficulty,
                "learning_objectives": [
                    "Understand Docker concepts and containers",
                    "Learn to create Dockerfiles",
                    "Master Docker Compose",
                    "Understand container orchestration"
                ],
                "key_concepts": ["docker", "containers", "dockerfile", "deployment"]
            },
            'git': {
                "scope": "Git version control and collaboration workflows",
                "description": "Learn Git fundamentals and collaborative development practices",
                "skill_type": "technical_skills",
                "difficulty": difficulty,
                "learning_objectives": [
                    "Understand Git basics and repositories",
                    "Learn branching and merging",
                    "Master collaborative workflows",
                    "Understand Git best practices"
                ],
                "key_concepts": ["git", "version-control", "branching", "collaboration"]
            }
        }
        
        return [base_contexts.get(skill, base_contexts['javascript'])]
    
    def test_article_agent(self, test_contexts, verbose):
        """Test the article scraper agent directly"""
        
        self.stdout.write(self.style.WARNING('📝 Testing Article Scraper Agent directly...'))
        
        try:
            agent = ArticleScraperAgent()
            
            for i, context in enumerate(test_contexts, 1):
                self.stdout.write(f'\n--- Test {i}: {context["scope"]} ---')
                
                if verbose:
                    self.stdout.write(f'Context: {json.dumps(context, indent=2)}')
                
                start_time = time.time()
                result = agent.find_articles(context)
                end_time = time.time()
                
                self.stdout.write(f'⏱️  Generation time: {end_time - start_time:.2f} seconds')
                
                if result.get('success', False):
                    articles = result.get('articles', [])
                    quality_score = result.get('quality_score', 0)
                    
                    self.stdout.write(self.style.SUCCESS(f'✅ Success! Found {len(articles)} articles'))
                    self.stdout.write(f'📊 Quality Score: {quality_score:.3f}')
                    
                    # Display articles
                    for j, article in enumerate(articles, 1):
                        title = article.get('title', 'Unknown Title')
                        url = article.get('url', 'No URL')
                        credibility = article.get('credibility_score', 0)
                        domain = article.get('source_domain', 'Unknown')
                        read_time = article.get('estimated_read_time', 'Unknown')
                        
                        self.stdout.write(f'  📄 Article {j}:')
                        self.stdout.write(f'     Title: {title}')
                        self.stdout.write(f'     URL: {url}')
                        self.stdout.write(f'     Source: {domain}')
                        self.stdout.write(f'     Credibility: {credibility:.3f}')
                        self.stdout.write(f'     Read Time: {read_time} min')
                        
                        if verbose and article.get('content_summary'):
                            self.stdout.write(f'     Summary: {article["content_summary"][:100]}...')
                    
                else:
                    error = result.get('error', 'Unknown error')
                    self.stdout.write(self.style.ERROR(f'❌ Failed: {error}'))
                    
                    # Show fallback articles if any
                    articles = result.get('articles', [])
                    if articles:
                        self.stdout.write(f'📋 Fallback articles provided: {len(articles)}')
                
                self.stdout.write('-' * 50)
                
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'💥 Error testing agent: {str(e)}'))
    
    def test_article_service(self, options, context):
        """Test the full article generation service"""
        
        user_id = options.get('user_id')
        node_id = options.get('node_id')
        
        if not user_id or not node_id:
            self.stdout.write(self.style.ERROR('❌ user-id and node-id are required for service testing'))
            return
        
        self.stdout.write(self.style.WARNING('🔧 Testing Article Generation Service...'))
        self.stdout.write(f'User ID: {user_id}')
        self.stdout.write(f'Node ID: {node_id}')
        
        try:
            service = ArticleGenerationService()
            
            # Test article generation
            self.stdout.write('\n📝 Generating article for node...')
            start_time = time.time()
            result = service.generate_article_for_node(user_id, node_id, context)
            end_time = time.time()
            
            self.stdout.write(f'⏱️  Total service time: {end_time - start_time:.2f} seconds')
            
            if result.get('success', False):
                self.stdout.write(self.style.SUCCESS('✅ Article generation successful!'))
                self.stdout.write(f'📄 Article ID: {result.get("article_id")}')
                self.stdout.write(f'📖 Title: {result.get("article_title")}')
                self.stdout.write(f'🔗 URL: {result.get("article_url")}')
                self.stdout.write(f'⭐ Credibility Score: {result.get("credibility_score", 0):.3f}')
                self.stdout.write(f'📊 Quality Score: {result.get("quality_score", 0):.3f}')
                self.stdout.write(f'📚 Total Articles Found: {result.get("total_articles_found", 0)}')
                
                # Test getting the article resource
                self.stdout.write('\n🔍 Retrieving stored article...')
                stored_article = service.get_article_resource(user_id, node_id)
                
                if stored_article:
                    self.stdout.write(self.style.SUCCESS('✅ Article retrieved successfully!'))
                    self.stdout.write(f'📊 Storage details:')
                    self.stdout.write(f'   - Article Type: {stored_article.get("article_type")}')
                    self.stdout.write(f'   - Difficulty: {stored_article.get("difficulty_level")}')
                    self.stdout.write(f'   - Read Time: {stored_article.get("estimated_read_time")} min')
                    self.stdout.write(f'   - Source Domain: {stored_article.get("source_domain")}')
                    self.stdout.write(f'   - Generation Status: {stored_article.get("generation_status")}')
                    
                    # Show generation stats
                    gen_stats = stored_article.get('generation_stats', {})
                    if gen_stats:
                        self.stdout.write(f'   - Generation Time: {gen_stats.get("generation_time_seconds", 0):.2f}s')
                        self.stdout.write(f'   - Sources Used: {gen_stats.get("sources_used", [])}')
                else:
                    self.stdout.write(self.style.WARNING('⚠️  Could not retrieve stored article'))
                
                # Test statistics
                self.stdout.write('\n📈 Getting generation statistics...')
                stats = service.get_generation_statistics(user_id)
                
                if stats.get('total_articles', 0) > 0:
                    self.stdout.write(f'📊 User Statistics:')
                    self.stdout.write(f'   - Total Articles: {stats.get("total_articles", 0)}')
                    self.stdout.write(f'   - Average Credibility: {stats.get("average_credibility", 0):.3f}')
                    self.stdout.write(f'   - Average Quality: {stats.get("average_quality", 0):.3f}')
                    self.stdout.write(f'   - High Credibility Count: {stats.get("high_credibility_count", 0)}')
                    self.stdout.write(f'   - Roadmap.sh Articles: {stats.get("roadmap_sh_count", 0)}')
                    
                    source_dist = stats.get('source_distribution', {})
                    if source_dist:
                        self.stdout.write(f'   - Source Distribution: {source_dist}')
                
            else:
                error = result.get('error', 'Unknown error')
                self.stdout.write(self.style.ERROR(f'❌ Article generation failed: {error}'))
                
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'💥 Error testing service: {str(e)}'))
    
    def handle_success(self):
        """Handle successful completion"""
        self.stdout.write(self.style.SUCCESS('\n🎉 Article scraper testing completed!'))
        self.stdout.write('\n💡 Tips:')
        self.stdout.write('   - Use --skill to test different skills (javascript, python, react, docker, git)')
        self.stdout.write('   - Use --difficulty to test different levels (beginner, intermediate, advanced)')
        self.stdout.write('   - Use --service-test with --user-id and --node-id to test the full service')
        self.stdout.write('   - Use --verbose for detailed output')
        
        # Show example commands
        self.stdout.write('\n📝 Example commands:')
        self.stdout.write('   python manage.py test_article_scraper --skill python --difficulty beginner')
        self.stdout.write('   python manage.py test_article_scraper --skill react --verbose')
        self.stdout.write('   python manage.py test_article_scraper --service-test --user-id USER_UUID --node-id NODE_UUID') 
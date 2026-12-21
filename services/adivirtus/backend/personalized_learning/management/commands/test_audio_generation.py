"""
Django management command to test the Dia audio generation service
"""

import os
from django.core.management.base import BaseCommand, CommandError
from personalized_learning.services.audio_generation_service import (
    AudioGenerationService,
    test_dia_audio_service
)


class Command(BaseCommand):
    help = 'Test the Dia audio generation service'

    def add_arguments(self, parser):
        parser.add_argument(
            '--text',
            type=str,
            default='hello i am aditya',
            help='Text to convert to audio (default: "hello i am aditya")'
        )
        parser.add_argument(
            '--check-connection',
            action='store_true',
            help='Only check if Dia service is accessible'
        )
        parser.add_argument(
            '--verbose',
            action='store_true',
            help='Show detailed output'
        )

    def handle(self, *args, **options):
        text = options['text']
        check_only = options['check_connection']
        verbose = options['verbose']
        
        self.stdout.write("=== Dia Audio Service Test ===")
        
        # Initialize service
        service = AudioGenerationService()
        
        # Test connection
        self.stdout.write(f"Testing connection to {service.dia_url}...")
        if service.test_connection():
            self.stdout.write(
                self.style.SUCCESS("✓ Dia service is accessible")
            )
        else:
            self.stdout.write(
                self.style.ERROR("✗ Cannot connect to Dia service")
            )
            self.stdout.write("Make sure the Dia service is running on http://127.0.0.1:7860")
            return
        
        if check_only:
            return
        
        # Generate audio
        self.stdout.write(f"\nGenerating audio for text: '{text}'")
        self.stdout.write("This may take 30-120 seconds...")
        
        try:
            result = test_dia_audio_service(text)
            
            if result["success"]:
                self.stdout.write(
                    self.style.SUCCESS("✓ Audio generation successful!")
                )
                self.stdout.write(f"Audio saved to: {result['audio_path']}")
                
                if verbose and "metadata" in result:
                    metadata = result["metadata"]
                    self.stdout.write("\n=== Generation Details ===")
                    self.stdout.write(f"Text: {metadata.get('text', 'N/A')}")
                    self.stdout.write(f"Max tokens: {metadata.get('max_new_tokens', 'N/A')}")
                    self.stdout.write(f"CFG scale: {metadata.get('cfg_scale', 'N/A')}")
                    self.stdout.write(f"Temperature: {metadata.get('temperature', 'N/A')}")
                    self.stdout.write(f"Generation time: {metadata.get('generation_time', 'N/A')}")
                
                # Check if file exists and show size
                audio_path = result["audio_path"]
                if os.path.exists(audio_path):
                    file_size = os.path.getsize(audio_path)
                    self.stdout.write(f"File size: {file_size:,} bytes ({file_size/1024:.1f} KB)")
                    
                    # Show file info
                    self.stdout.write(f"\nTo play the audio file:")
                    self.stdout.write(f"  - File path: {audio_path}")
                    if "audio_url" in result:
                        self.stdout.write(f"  - Web URL: {result['audio_url']}")
                else:
                    self.stdout.write(
                        self.style.WARNING(f"Warning: Audio file not found at {audio_path}")
                    )
                    
            else:
                self.stdout.write(
                    self.style.ERROR(f"✗ Audio generation failed: {result['error']}")
                )
                
        except Exception as e:
            self.stdout.write(
                self.style.ERROR(f"✗ Test failed with exception: {str(e)}")
            )
            raise CommandError(f"Audio generation test failed: {str(e)}")
        
        self.stdout.write("\n=== Test Complete ===") 
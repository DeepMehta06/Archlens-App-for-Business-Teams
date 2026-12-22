"""
LLM Utilities for Learning Path Generation

Provides LiteLLM-based token counting and model configuration to support
newer GPT models like gpt-4.1-nano-2025-04-14 that aren't supported by tiktoken.
"""

import logging
import os
import warnings
from typing import Optional, Dict, Any, List
from litellm import completion, token_counter as litellm_token_counter, get_max_tokens
from langchain_openai import ChatOpenAI
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger(__name__)

# Model configuration
DEFAULT_MODEL = "gpt-4.1-nano-2025-04-14"
FALLBACK_MODEL = "gpt-4o-mini"
DEFAULT_TEMPERATURE = 0.3


def configure_logging_for_tiktoken_warnings():
    """
    Configure logging to suppress tiktoken-related warnings from LangChain callbacks
    """
    try:
        # Suppress specific tiktoken warnings at the logging level
        logging.getLogger('langchain_core.callbacks.manager').setLevel(logging.ERROR)
        logging.getLogger('langchain_community.callbacks').setLevel(logging.ERROR)
        logging.getLogger('tiktoken').setLevel(logging.ERROR)
        
        # Use warnings filter for tiktoken-related warnings
        warnings.filterwarnings("ignore", message=".*Could not automatically map.*to a tokeniser.*")
        warnings.filterwarnings("ignore", message=".*tiktoken.*")
        warnings.filterwarnings("ignore", category=UserWarning, module=".*callbacks.*")
        
        # Suppress specific callback manager warnings
        warnings.filterwarnings("ignore", category=UserWarning, 
                              message=".*Error in.*callback.*")
        
        logger.info("Configured logging to suppress tiktoken-related warnings")
        return True
        
    except Exception as e:
        logger.warning(f"Could not configure tiktoken warning suppression: {str(e)}")
        return False


# Configure warnings suppression on module import
configure_logging_for_tiktoken_warnings()


def disable_token_callbacks():
    """
    Disable token counting callbacks to prevent tiktoken warnings
    
    This function provides comprehensive suppression of tiktoken-related warnings
    and callback issues that can occur with newer GPT models.
    """
    import os
    import warnings
    import logging
    
    # Suppress tiktoken warnings
    warnings.filterwarnings("ignore", message=".*tiktoken.*")
    warnings.filterwarnings("ignore", message=".*token.*")
    warnings.filterwarnings("ignore", message=".*Could not automatically map.*")
    
    # Configure logging to suppress tiktoken-related warnings
    tiktoken_logger = logging.getLogger('tiktoken')
    tiktoken_logger.setLevel(logging.ERROR)
    
    openai_logger = logging.getLogger('openai')
    openai_logger.setLevel(logging.ERROR)
    
    langchain_logger = logging.getLogger('langchain_core.callbacks.manager')
    langchain_logger.setLevel(logging.ERROR)
    
    # Set environment variables to disable callbacks
    os.environ['LANGCHAIN_CALLBACKS_MANAGER'] = 'false'
    os.environ['LANGCHAIN_VERBOSE'] = 'false'
    os.environ['LANGCHAIN_TRACING_V2'] = 'false'
    
    logger.info("Token counting callbacks disabled to prevent tiktoken warnings")


class LiteLLMTokenCounter:
    """Token counter using LiteLLM for accurate counting with newer models"""
    
    def __init__(self, model: str = DEFAULT_MODEL):
        self.model = model
    
    def count_tokens(self, text: str) -> int:
        """
        Count tokens in text using LiteLLM
        
        Args:
            text: Text to count tokens for
            
        Returns:
            int: Number of tokens
        """
        try:
            token_count = litellm_token_counter(model=self.model, text=text)
            return token_count
        except Exception as e:
            logger.warning(f"Error counting tokens with LiteLLM for model {self.model}: {str(e)}")
            # Fallback to rough estimation
            return len(str(text)) // 4
    
    def count_messages_tokens(self, messages: List[Dict[str, str]]) -> int:
        """
        Count tokens in a list of messages
        
        Args:
            messages: List of message dictionaries with 'role' and 'content'
            
        Returns:
            int: Number of tokens
        """
        try:
            total_tokens = 0
            for message in messages:
                content = message.get('content', '')
                total_tokens += self.count_tokens(content)
            # Add overhead for message formatting (roughly 4 tokens per message)
            total_tokens += len(messages) * 4
            return total_tokens
        except Exception as e:
            logger.warning(f"Error counting message tokens: {str(e)}")
            # Fallback estimation
            total_chars = sum(len(str(msg.get('content', ''))) for msg in messages)
            return total_chars // 4
    
    def get_max_tokens(self) -> int:
        """
        Get maximum tokens for the model
        
        Returns:
            int: Maximum tokens
        """
        try:
            max_tokens = get_max_tokens(self.model)
            return max_tokens
        except Exception as e:
            logger.warning(f"Error getting max tokens for model {self.model}: {str(e)}")
            # Return a reasonable default
            return 8192


class LiteLLMChatProvider:
    """ChatOpenAI provider that uses LiteLLM for token counting"""
    
    def __init__(self, model: str = DEFAULT_MODEL, temperature: float = DEFAULT_TEMPERATURE):
        self.model = model
        self.temperature = temperature
        self.token_counter = LiteLLMTokenCounter(model)
    
    def create_chat_llm(self) -> ChatOpenAI:
        """
        Create a ChatOpenAI instance configured for the model
        
        Returns:
            ChatOpenAI: Configured chat LLM instance
        """
        try:
            # Ensure warnings are suppressed before creating LLM
            configure_logging_for_tiktoken_warnings()
            
            # Create ChatOpenAI without tiktoken_model_name to avoid conflicts
            # Also disable callbacks that use tiktoken
            llm = ChatOpenAI(
                model=self.model,
                temperature=self.temperature,
                # Remove tiktoken_model_name to prevent tiktoken usage
                # Disable token usage tracking to avoid tiktoken callbacks
                model_kwargs={
                    "logit_bias": {},  # Empty logit bias to avoid token-related issues
                }
            )
            
            logger.info(f"Created ChatOpenAI instance for model: {self.model}")
            return llm
            
        except Exception as e:
            logger.error(f"Error creating ChatOpenAI for model {self.model}: {str(e)}")
            # Fallback to a supported model
            logger.info(f"Falling back to model: {FALLBACK_MODEL}")
            return ChatOpenAI(
                model=FALLBACK_MODEL,
                temperature=self.temperature,
            )
    
    def estimate_tokens_for_prompt(self, prompt: str) -> int:
        """
        Estimate tokens for a prompt
        
        Args:
            prompt: The prompt text
            
        Returns:
            int: Estimated token count
        """
        return self.token_counter.count_tokens(prompt)
    
    def check_token_limits(self, prompt: str, max_completion_tokens: int = 1000) -> bool:
        """
        Check if prompt fits within model token limits
        
        Args:
            prompt: The prompt text
            max_completion_tokens: Maximum tokens reserved for completion
            
        Returns:
            bool: True if prompt fits within limits
        """
        prompt_tokens = self.estimate_tokens_for_prompt(prompt)
        max_model_tokens = self.token_counter.get_max_tokens()
        
        return (prompt_tokens + max_completion_tokens) <= max_model_tokens
    
    def truncate_prompt_to_fit(self, prompt: str, max_completion_tokens: int = 1000) -> str:
        """
        Truncate prompt to fit within token limits
        
        Args:
            prompt: The original prompt
            max_completion_tokens: Tokens to reserve for completion
            
        Returns:
            str: Truncated prompt that fits within limits
        """
        max_model_tokens = self.token_counter.get_max_tokens()
        max_prompt_tokens = max_model_tokens - max_completion_tokens
        
        if self.estimate_tokens_for_prompt(prompt) <= max_prompt_tokens:
            return prompt
        
        # Rough truncation based on character count
        # This is approximate since token/char ratio varies
        char_to_token_ratio = len(prompt) / self.estimate_tokens_for_prompt(prompt)
        max_chars = int(max_prompt_tokens * char_to_token_ratio * 0.9)  # 90% to be safe
        
        truncated = prompt[:max_chars]
        
        # Try to end at a sentence boundary
        last_period = truncated.rfind('.')
        if last_period > len(truncated) * 0.8:
            truncated = truncated[:last_period + 1]
        
        return truncated + "\n\n[Content truncated to fit token limits]"


# Global instances for easy access
default_token_counter = LiteLLMTokenCounter()
chat_provider = LiteLLMChatProvider()


def get_token_count(text: str, model: str = DEFAULT_MODEL) -> int:
    """
    Convenience function to get token count for text
    
    Args:
        text: Text to count tokens for
        model: Model to use for counting (default: gpt-4.1-nano-2025-04-14)
        
    Returns:
        int: Number of tokens
    """
    counter = LiteLLMTokenCounter(model)
    return counter.count_tokens(text)


def create_optimized_chat_llm(model: str = DEFAULT_MODEL, temperature: float = DEFAULT_TEMPERATURE) -> ChatOpenAI:
    """
    Create an optimized ChatOpenAI instance using LiteLLM for token management
    
    Args:
        model: Model name (default: gpt-4.1-nano-2025-04-14)
        temperature: Temperature for generation
        
    Returns:
        ChatOpenAI: Configured chat LLM instance
    """
    # Ensure warnings are suppressed before creating LLM
    configure_logging_for_tiktoken_warnings()
    
    provider = LiteLLMChatProvider(model, temperature)
    return provider.create_chat_llm()


def validate_prompt_length(prompt: str, model: str = DEFAULT_MODEL, max_completion_tokens: int = 1000) -> Dict[str, Any]:
    """
    Validate and provide information about prompt length
    
    Args:
        prompt: The prompt to validate
        model: Model to validate against
        max_completion_tokens: Tokens to reserve for completion
        
    Returns:
        Dict with validation results
    """
    provider = LiteLLMChatProvider(model)
    
    prompt_tokens = provider.estimate_tokens_for_prompt(prompt)
    max_tokens = provider.token_counter.get_max_tokens()
    fits_limit = provider.check_token_limits(prompt, max_completion_tokens)
    
    return {
        'prompt_tokens': prompt_tokens,
        'max_model_tokens': max_tokens,
        'max_completion_tokens': max_completion_tokens,
        'total_used_tokens': prompt_tokens + max_completion_tokens,
        'fits_within_limits': fits_limit,
        'utilization_percentage': ((prompt_tokens + max_completion_tokens) / max_tokens) * 100
    } 
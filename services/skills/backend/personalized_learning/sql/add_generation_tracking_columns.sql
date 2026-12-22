-- Add content generation tracking columns to learning_path_metadata table
-- This migration adds columns to track the status and results of content generation

-- Add generation_status column to track overall generation status
ALTER TABLE learning_path_metadata 
ADD COLUMN IF NOT EXISTS generation_status VARCHAR(50) DEFAULT 'pending';

-- Add generation_results column to store detailed generation results as JSON
ALTER TABLE learning_path_metadata 
ADD COLUMN IF NOT EXISTS generation_results JSONB DEFAULT '{}';

-- Add content_generated_at column to track when content generation was completed
ALTER TABLE learning_path_metadata 
ADD COLUMN IF NOT EXISTS content_generated_at TIMESTAMP WITH TIME ZONE;

-- Add index on generation_status for efficient queries
CREATE INDEX IF NOT EXISTS idx_learning_path_metadata_generation_status 
ON learning_path_metadata(generation_status);

-- Add index on content_generated_at for date-based queries
CREATE INDEX IF NOT EXISTS idx_learning_path_metadata_content_generated_at 
ON learning_path_metadata(content_generated_at);

-- Add comment to document the new columns
COMMENT ON COLUMN learning_path_metadata.generation_status IS 'Status of content generation: pending, in_progress, completed, partial_success, failed';
COMMENT ON COLUMN learning_path_metadata.generation_results IS 'Detailed results of content generation process including node-level results';
COMMENT ON COLUMN learning_path_metadata.content_generated_at IS 'Timestamp when content generation was completed'; 
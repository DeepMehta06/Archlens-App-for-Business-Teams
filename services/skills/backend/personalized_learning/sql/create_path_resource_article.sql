-- Create path_resource_article table for storing article learning resources
CREATE TABLE IF NOT EXISTS path_resource_article (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    node_id UUID NOT NULL REFERENCES learning_path_nodes(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    
    -- Article content and metadata
    article_title TEXT NOT NULL,
    article_url TEXT NOT NULL,
    article_content JSONB, -- Stores scraped content, summary, key points
    source_domain TEXT NOT NULL, -- e.g., 'roadmap.sh', 'mdn.mozilla.org'
    source_credibility_score DECIMAL(3,2) DEFAULT 0.0, -- 0.0 to 1.0
    
    -- Article classification
    article_type VARCHAR(50) DEFAULT 'guide', -- guide, tutorial, documentation, reference
    difficulty_level VARCHAR(20) DEFAULT 'intermediate', -- beginner, intermediate, advanced
    estimated_read_time INTEGER, -- in minutes
    
    -- Scraping metadata
    scraped_at TIMESTAMP WITH TIME ZONE,
    last_validated TIMESTAMP WITH TIME ZONE,
    scraping_method VARCHAR(50) DEFAULT 'intelligent', -- intelligent, fallback, manual
    content_quality_score DECIMAL(3,2) DEFAULT 0.0, -- 0.0 to 1.0
    
    -- Generation tracking
    generation_parameters JSONB, -- Stores search terms, filters used
    generation_status VARCHAR(20) DEFAULT 'pending', -- pending, generating, ready, failed
    generation_error TEXT,
    generation_stats JSONB, -- word count, links found, etc.
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_path_resource_article_node_id ON path_resource_article(node_id);
CREATE INDEX IF NOT EXISTS idx_path_resource_article_user_id ON path_resource_article(user_id);
CREATE INDEX IF NOT EXISTS idx_path_resource_article_status ON path_resource_article(generation_status);
CREATE INDEX IF NOT EXISTS idx_path_resource_article_source ON path_resource_article(source_domain);
CREATE INDEX IF NOT EXISTS idx_path_resource_article_credibility ON path_resource_article(source_credibility_score DESC);
CREATE INDEX IF NOT EXISTS idx_path_resource_article_created ON path_resource_article(created_at DESC);

-- Create composite index for efficient filtering
CREATE INDEX IF NOT EXISTS idx_path_resource_article_composite ON path_resource_article(user_id, generation_status, source_credibility_score DESC);

-- Add RLS policies
ALTER TABLE path_resource_article ENABLE ROW LEVEL SECURITY;

-- Users can only access their own article resources
CREATE POLICY "Users can view own article resources" ON path_resource_article
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own article resources" ON path_resource_article
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own article resources" ON path_resource_article
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own article resources" ON path_resource_article
    FOR DELETE USING (auth.uid() = user_id);

-- Add trigger for updated_at
CREATE OR REPLACE FUNCTION update_path_resource_article_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_path_resource_article_updated_at
    BEFORE UPDATE ON path_resource_article
    FOR EACH ROW
    EXECUTE FUNCTION update_path_resource_article_updated_at(); 
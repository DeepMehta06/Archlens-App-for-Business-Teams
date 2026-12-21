-- Create learning path metadata table
CREATE TABLE IF NOT EXISTS learning_path_metadata (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    skill_id VARCHAR(255) NOT NULL,
    skill_name VARCHAR(255) NOT NULL,
    skill_type VARCHAR(50) NOT NULL CHECK (skill_type IN ('technical_skills', 'soft_skills', 'domain_knowledge', 'sop')),
    gap_percentage DECIMAL(5,2) NOT NULL,
    node_count INTEGER NOT NULL DEFAULT 0,
    total_estimated_hours INTEGER,
    difficulty_level VARCHAR(20),
    status VARCHAR(20) NOT NULL DEFAULT 'generating' CHECK (status IN ('generating', 'ready', 'in_progress', 'completed', 'failed')),
    
    -- Store additional context data
    skill_gap_context JSONB DEFAULT '{}',
    learner_profile_context JSONB DEFAULT '{}',
    
    -- ADDIE analysis results
    analysis_results JSONB DEFAULT '{}',
    design_decisions JSONB DEFAULT '{}',
    
    -- Path metadata
    learning_objectives JSONB DEFAULT '[]',
    success_criteria JSONB DEFAULT '[]',
    prerequisites JSONB DEFAULT '[]',
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    UNIQUE(user_id, skill_id)
);

-- Create learning path nodes table
CREATE TABLE IF NOT EXISTS learning_path_nodes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    path_id UUID NOT NULL REFERENCES learning_path_metadata(id) ON DELETE CASCADE,
    node_number INTEGER NOT NULL,
    node_type VARCHAR(20) NOT NULL CHECK (node_type IN ('video', 'audio', 'document', 'article')),
    
    -- Node content metadata
    scope TEXT NOT NULL,
    description TEXT NOT NULL,
    gap_reduction_percentage DECIMAL(5,2) NOT NULL,
    estimated_duration_minutes INTEGER,
    
    -- Learning structure
    learning_objectives JSONB DEFAULT '[]',
    key_concepts JSONB DEFAULT '[]',
    prerequisites JSONB DEFAULT '[]',
    
    -- Content generation context
    content_context JSONB DEFAULT '{}',
    difficulty_level VARCHAR(20),
    
    -- Status and metadata
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'generating', 'ready', 'failed')),
    content_metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    UNIQUE(path_id, node_number)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_learning_path_metadata_user_id ON learning_path_metadata(user_id);
CREATE INDEX IF NOT EXISTS idx_learning_path_metadata_skill_id ON learning_path_metadata(skill_id);
CREATE INDEX IF NOT EXISTS idx_learning_path_metadata_status ON learning_path_metadata(status);
CREATE INDEX IF NOT EXISTS idx_learning_path_nodes_path_id ON learning_path_nodes(path_id);
CREATE INDEX IF NOT EXISTS idx_learning_path_nodes_status ON learning_path_nodes(status);

-- Enable Row Level Security
ALTER TABLE learning_path_metadata ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_path_nodes ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for learning_path_metadata
CREATE POLICY "Users can view their own learning path metadata" ON learning_path_metadata
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own learning path metadata" ON learning_path_metadata
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own learning path metadata" ON learning_path_metadata
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own learning path metadata" ON learning_path_metadata
    FOR DELETE USING (auth.uid() = user_id);

-- Create RLS policies for learning_path_nodes
CREATE POLICY "Users can view nodes of their own learning paths" ON learning_path_nodes
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM learning_path_metadata 
            WHERE learning_path_metadata.id = learning_path_nodes.path_id 
            AND learning_path_metadata.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert nodes for their own learning paths" ON learning_path_nodes
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM learning_path_metadata 
            WHERE learning_path_metadata.id = learning_path_nodes.path_id 
            AND learning_path_metadata.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can update nodes of their own learning paths" ON learning_path_nodes
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM learning_path_metadata 
            WHERE learning_path_metadata.id = learning_path_nodes.path_id 
            AND learning_path_metadata.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can delete nodes of their own learning paths" ON learning_path_nodes
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM learning_path_metadata 
            WHERE learning_path_metadata.id = learning_path_nodes.path_id 
            AND learning_path_metadata.user_id = auth.uid()
        )
    );

-- Create updated_at trigger function if it doesn't exist
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers to automatically update updated_at
CREATE TRIGGER update_learning_path_metadata_updated_at 
    BEFORE UPDATE ON learning_path_metadata 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_learning_path_nodes_updated_at 
    BEFORE UPDATE ON learning_path_nodes 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column(); 
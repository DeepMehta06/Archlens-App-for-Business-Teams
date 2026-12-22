-- Schema for a NEW, blank Supabase project, covering every table and function that the
-- Skills service code used by the Forge adapter touches. Idempotent: safe to run more than once.
-- Run it in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Then seed the taxonomy: python seed_supabase.py  (see that file).
--
-- Differences from the original Skills service schema, on purpose:
--  * ideal_skill_matrix / baseline_skill_matrix have NO foreign keys on user_id / assessment_id,
--    because the Forge adapter writes a service user id that is not a Supabase auth user.
--  * Row level security is ON with no policies: the browser-side publishable key can read nothing;
--    only the backend's secret (service) key, which bypasses RLS, can.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS skills_taxonomy (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    skill_id VARCHAR(100) UNIQUE NOT NULL,
    canonical_name VARCHAR(200) NOT NULL,
    category VARCHAR(50) NOT NULL,
    subcategory VARCHAR(100),
    description TEXT,
    competency_range_min INTEGER DEFAULT 1,
    competency_range_max INTEGER DEFAULT 100,
    aliases TEXT[] DEFAULT '{}',
    keywords TEXT[] DEFAULT '{}',
    industry_tags TEXT[] DEFAULT '{}',
    source_type VARCHAR(50) DEFAULT 'manual',
    organization VARCHAR(200),
    usage_count INTEGER DEFAULT 0,
    confidence_score DECIMAL(3,2) DEFAULT 1.0,
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    created_by UUID,
    approved_by UUID,
    approved_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS skills_embeddings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    skill_id VARCHAR(100) UNIQUE REFERENCES skills_taxonomy(skill_id) ON DELETE CASCADE,
    embedding vector(1536),
    text_content TEXT,
    embedding_version VARCHAR(40) DEFAULT 'gemini-embedding-001',
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pending_skills (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    skill_name VARCHAR(200) NOT NULL,
    category VARCHAR(50) NOT NULL,
    subcategory VARCHAR(100),
    description TEXT,
    suggested_competency_level INTEGER,
    source_type VARCHAR(50) NOT NULL,
    source_data JSONB,
    organization VARCHAR(200),
    similarity_to_existing DECIMAL(3,2),
    similar_skills JSONB,
    confidence_score DECIMAL(3,2),
    auto_approved BOOLEAN DEFAULT FALSE,
    status VARCHAR(20) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT NOW(),
    reviewed_at TIMESTAMP,
    reviewed_by UUID,
    review_notes TEXT,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- for a project created from an earlier version of this file
ALTER TABLE pending_skills ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS skill_relationships (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    parent_skill_id VARCHAR(100) REFERENCES skills_taxonomy(skill_id),
    child_skill_id VARCHAR(100) REFERENCES skills_taxonomy(skill_id),
    relationship_type VARCHAR(50),
    strength DECIMAL(3,2) DEFAULT 1.0,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ideal_skill_matrix (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID,
    assessment_id UUID,
    skill_matrix JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS baseline_skill_matrix (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID,
    assessment_id UUID,
    sct_initial_id UUID,
    ideal_skill_matrix_id UUID,
    skill_matrix JSONB NOT NULL,
    status VARCHAR(30) DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skills_taxonomy_category ON skills_taxonomy(category);
CREATE INDEX IF NOT EXISTS idx_skills_taxonomy_status ON skills_taxonomy(status);
CREATE INDEX IF NOT EXISTS idx_skills_embeddings_skill_id ON skills_embeddings(skill_id);
CREATE INDEX IF NOT EXISTS idx_skills_embeddings_vec ON skills_embeddings USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_pending_skills_status ON pending_skills(status);
CREATE INDEX IF NOT EXISTS idx_baseline_user ON baseline_skill_matrix(user_id, created_at DESC);

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_skills_taxonomy_updated_at ON skills_taxonomy;
CREATE TRIGGER update_skills_taxonomy_updated_at BEFORE UPDATE
    ON skills_taxonomy FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_baseline_skill_matrix_updated_at ON baseline_skill_matrix;
CREATE TRIGGER update_baseline_skill_matrix_updated_at BEFORE UPDATE
    ON baseline_skill_matrix FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE FUNCTION match_skills (
  query_embedding vector(1536),
  match_threshold float DEFAULT 0.8,
  match_count int DEFAULT 5
)
RETURNS TABLE (
  skill_id text,
  canonical_name text,
  category text,
  subcategory text,
  description text,
  similarity float,
  usage_count int
)
LANGUAGE SQL STABLE
AS $$
  SELECT
    st.skill_id::text,
    st.canonical_name::text,
    st.category::text,
    st.subcategory::text,
    st.description,
    (1 - (se.embedding <=> query_embedding))::float AS similarity,
    st.usage_count
  FROM skills_embeddings se
  JOIN skills_taxonomy st ON se.skill_id = st.skill_id
  WHERE st.status = 'active'
    AND 1 - (se.embedding <=> query_embedding) > match_threshold
  ORDER BY se.embedding <=> query_embedding
  LIMIT match_count;
$$;

CREATE OR REPLACE FUNCTION find_similar_skills_for_new (
  query_embedding vector(1536),
  skill_name text,
  category text DEFAULT NULL,
  similarity_threshold float DEFAULT 0.85
)
RETURNS TABLE (
  skill_id text,
  canonical_name text,
  category text,
  similarity float,
  should_merge boolean
)
LANGUAGE SQL STABLE
AS $$
  SELECT
    st.skill_id::text,
    st.canonical_name::text,
    st.category::text,
    (1 - (se.embedding <=> query_embedding))::float AS similarity,
    CASE
      WHEN 1 - (se.embedding <=> query_embedding) > 0.95 THEN true
      WHEN 1 - (se.embedding <=> query_embedding) > 0.90 AND st.category = $3 THEN true
      ELSE false
    END AS should_merge
  FROM skills_embeddings se
  JOIN skills_taxonomy st ON se.skill_id = st.skill_id
  WHERE st.status = 'active'
    AND 1 - (se.embedding <=> query_embedding) > similarity_threshold
    AND ($3 IS NULL OR st.category = $3)
  ORDER BY se.embedding <=> query_embedding
  LIMIT 10;
$$;

CREATE OR REPLACE FUNCTION increment_skill_usage(p_skill_id text)
RETURNS void
LANGUAGE SQL
AS $$
  UPDATE skills_taxonomy
  SET usage_count = usage_count + 1,
      updated_at = NOW()
  WHERE skill_id = p_skill_id;
$$;

ALTER TABLE skills_taxonomy ENABLE ROW LEVEL SECURITY;
ALTER TABLE skills_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE pending_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE skill_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE ideal_skill_matrix ENABLE ROW LEVEL SECURITY;
ALTER TABLE baseline_skill_matrix ENABLE ROW LEVEL SECURITY;

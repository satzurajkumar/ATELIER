CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Trigger function to automatically keep updated_at current
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Users, Roles & Taste Profiles
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'contributor', 'user')),
  bio TEXT DEFAULT '',
  preferred_styles TEXT[] DEFAULT '{}',
  preferred_vibes TEXT[] DEFAULT '{}',
  preferred_colors TEXT[] DEFAULT '{}',
  preferred_materials TEXT[] DEFAULT '{}',
  preferred_categories TEXT[] DEFAULT '{}',
  avatar_color TEXT DEFAULT '#1c1917',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Digital Assets (Apparel, Accessories, Backgrounds, Props, Pose References)
CREATE TABLE assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('apparel', 'accessory', 'background', 'prop', 'pose')),
  slot TEXT NOT NULL, -- e.g. 'top', 'skirt', 'dress', 'shoes', 'bag', 'background', 'table', 'chair', 'pose'
  image_url TEXT NOT NULL, -- e.g. '/uploads/17337582-skirt.webp'
  file_key TEXT NOT NULL,  -- local filename now; R2/S3 object key later
  file_type TEXT NOT NULL CHECK (file_type IN ('image/png', 'image/webp')),
  style TEXT,              -- nullable for neutral props/backgrounds
  color_name TEXT,
  color_hex TEXT DEFAULT '#000000',
  material TEXT,
  vibe TEXT,
  tags TEXT[] DEFAULT '{}',          -- flexible search tags
  metadata JSONB DEFAULT '{}'::jsonb, -- extensible attributes (brand, season, dimensions, etc.)
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE, -- soft delete to preserve historical outfits
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_assets_updated_at
BEFORE UPDATE ON assets
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Saved Outfits / Scenes
CREATE TABLE outfits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  compiled_prompt TEXT,
  notes TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_outfits_updated_at
BEFORE UPDATE ON outfits
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Junction Table: Outfit <-> Assets (Preserves integrity, layer order, and scene positioning)
CREATE TABLE outfit_assets (
  outfit_id UUID NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
  asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  slot_used TEXT NOT NULL,
  z_index INT NOT NULL DEFAULT 0,       -- layer ordering for visual canvas
  transform JSONB DEFAULT '{}'::jsonb,  -- future x/y/scale/rotation for scene builder
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (outfit_id, asset_id)
);

-- 5. AI Generation History (Supports multiple renders & vendors per outfit)
CREATE TABLE generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  outfit_id UUID REFERENCES outfits(id) ON DELETE SET NULL,
  provider TEXT NOT NULL,               -- e.g. 'gemini', 'openai', 'local-sd', 'flux'
  model TEXT,                           -- e.g. 'gemini-3.1-flash-image', 'gpt-image-1'
  prompt TEXT NOT NULL,
  reference_asset_ids UUID[] DEFAULT '{}',
  image_url TEXT,                       -- e.g. '/generations/render-123.png'
  file_key TEXT,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed')),
  error_message TEXT,
  settings JSONB DEFAULT '{}'::jsonb,   -- aspect ratio, seed, steps, etc.
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Asset Usage & Co-Selection Telemetry (Drives Personalized & "Most Used" Recommendations)
CREATE TABLE IF NOT EXISTS asset_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('select', 'save_outfit', 'generate')),
  co_asset_ids UUID[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Site Visit Telemetry (Powers Admin Analytics & Retention Cohorts)
CREATE TABLE IF NOT EXISTS site_visit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_key TEXT NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  path TEXT NOT NULL,
  referrer TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Semantic Search Vector Index (pgvector HNSW when installed + float8[] portable storage)
CREATE TABLE IF NOT EXISTS asset_embeddings (
  asset_id UUID PRIMARY KEY REFERENCES assets(id) ON DELETE CASCADE,
  embedding_model TEXT NOT NULL,
  embedding_dim INT NOT NULL,
  embedding_provider TEXT NOT NULL,
  embedding_text TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  embedding_array DOUBLE PRECISION[] NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
    CREATE EXTENSION IF NOT EXISTS "vector";
    EXECUTE 'ALTER TABLE asset_embeddings ADD COLUMN IF NOT EXISTS embedding vector(384)';
    EXECUTE 'UPDATE asset_embeddings SET embedding = (embedding_array::real[])::vector(384) WHERE embedding IS NULL AND embedding_dim = 384';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_asset_embeddings_hnsw ON asset_embeddings USING hnsw (embedding vector_cosine_ops)';
  END IF;
END $$;

-- Indexes for fast filtering and lookups
CREATE INDEX idx_assets_active_category ON assets (category, slot) WHERE is_archived = FALSE;
CREATE INDEX idx_assets_tags ON assets USING GIN (tags);
CREATE INDEX idx_assets_metadata ON assets USING GIN (metadata);
CREATE INDEX idx_outfit_assets_asset_id ON outfit_assets (asset_id);
CREATE INDEX idx_generations_outfit_id ON generations (outfit_id);
CREATE INDEX IF NOT EXISTS idx_usage_events_asset_id ON asset_usage_events (asset_id);
CREATE INDEX IF NOT EXISTS idx_usage_events_user_id ON asset_usage_events (user_id);
CREATE INDEX IF NOT EXISTS idx_usage_events_created_at ON asset_usage_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON user_sessions (token);
CREATE INDEX IF NOT EXISTS idx_site_visits_created_at ON site_visit_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_visits_visitor_key ON site_visit_events (visitor_key, created_at);
CREATE INDEX IF NOT EXISTS idx_site_visits_user_id ON site_visit_events (user_id);
CREATE INDEX IF NOT EXISTS idx_asset_embeddings_model_hash ON asset_embeddings (embedding_model, content_hash);
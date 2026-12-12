import { query } from "./db";

let schemaBootstrapPromise: Promise<void> | null = null;

/**
 * Ensures user profile, session, RBAC foreign keys, and usage-telemetry tables
 * exist idempotently on any existing or fresh PostgreSQL database.
 */
export async function ensureStudioSchema(): Promise<void> {
  if (!schemaBootstrapPromise) {
    schemaBootstrapPromise = (async () => {
      await query(`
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
        )
      `);

      await query(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_trigger WHERE tgname = 'trg_users_updated_at'
          ) THEN
            CREATE TRIGGER trg_users_updated_at
            BEFORE UPDATE ON users
            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
          END IF;
        END $$;
      `);

      await query(`
        CREATE TABLE IF NOT EXISTS user_sessions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          token TEXT NOT NULL UNIQUE,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await query(`
        CREATE TABLE IF NOT EXISTS asset_usage_events (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES users(id) ON DELETE SET NULL,
          asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
          event_type TEXT NOT NULL CHECK (event_type IN ('select', 'save_outfit', 'generate')),
          co_asset_ids UUID[] DEFAULT '{}',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await query(`
        CREATE TABLE IF NOT EXISTS site_visit_events (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          visitor_key TEXT NOT NULL,
          user_id UUID REFERENCES users(id) ON DELETE SET NULL,
          path TEXT NOT NULL,
          referrer TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await query(`
        CREATE TABLE IF NOT EXISTS asset_embeddings (
          asset_id UUID PRIMARY KEY REFERENCES assets(id) ON DELETE CASCADE,
          embedding_model TEXT NOT NULL,
          embedding_dim INT NOT NULL,
          embedding_provider TEXT NOT NULL,
          embedding_text TEXT NOT NULL,
          content_hash TEXT NOT NULL,
          embedding_array DOUBLE PRECISION[] NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
            CREATE EXTENSION IF NOT EXISTS "vector";
            EXECUTE 'ALTER TABLE asset_embeddings ADD COLUMN IF NOT EXISTS embedding vector(384)';
            EXECUTE 'UPDATE asset_embeddings SET embedding = (embedding_array::real[])::vector(384) WHERE embedding IS NULL AND embedding_dim = 384';
            EXECUTE 'CREATE INDEX IF NOT EXISTS idx_asset_embeddings_hnsw ON asset_embeddings USING hnsw (embedding vector_cosine_ops)';
          END IF;
        END $$;
      `);

      // Add ownership/attribution columns safely to pre-existing tables
      await query(
        `ALTER TABLE assets ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL`
      );
      await query(
        `ALTER TABLE outfits ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL`
      );
      await query(
        `ALTER TABLE generations ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL`
      );
      await query(
        `ALTER TABLE asset_usage_events ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL`
      );

      await query(
        `CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON user_sessions (token)`
      );
      await query(
        `CREATE INDEX IF NOT EXISTS idx_usage_events_asset_id ON asset_usage_events (asset_id)`
      );
      await query(
        `CREATE INDEX IF NOT EXISTS idx_usage_events_user_id ON asset_usage_events (user_id)`
      );
      await query(
        `CREATE INDEX IF NOT EXISTS idx_usage_events_created_at ON asset_usage_events (created_at DESC)`
      );
      await query(
        `CREATE INDEX IF NOT EXISTS idx_assets_created_by ON assets (created_by)`
      );
      await query(
        `CREATE INDEX IF NOT EXISTS idx_outfits_user_id ON outfits (user_id)`
      );
      await query(
        `CREATE INDEX IF NOT EXISTS idx_generations_user_id ON generations (user_id)`
      );
      await query(
        `CREATE INDEX IF NOT EXISTS idx_site_visits_created_at ON site_visit_events (created_at DESC)`
      );
      await query(
        `CREATE INDEX IF NOT EXISTS idx_site_visits_visitor_key ON site_visit_events (visitor_key, created_at)`
      );
      await query(
        `CREATE INDEX IF NOT EXISTS idx_site_visits_user_id ON site_visit_events (user_id)`
      );
      await query(
        `CREATE INDEX IF NOT EXISTS idx_asset_embeddings_model_hash ON asset_embeddings (embedding_model, content_hash)`
      );
    })().catch((err) => {
      schemaBootstrapPromise = null;
      throw err;
    });
  }

  return schemaBootstrapPromise;
}

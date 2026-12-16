CREATE TABLE IF NOT EXISTS models (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  display_name TEXT,
  provider TEXT NOT NULL,
  provider_slug TEXT NOT NULL,
  tier TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  input_price REAL,
  output_price REAL,
  context_window INTEGER,
  max_output INTEGER,
  arena_elo REAL,
  tokens_per_second REAL,
  open_weight INTEGER DEFAULT 0,
  votes INTEGER DEFAULT 0,
  updated_at TEXT,
  data_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_models_status ON models(status);
CREATE INDEX IF NOT EXISTS idx_models_provider ON models(provider_slug, status);
CREATE INDEX IF NOT EXISTS idx_models_tier ON models(tier, status);
CREATE INDEX IF NOT EXISTS idx_models_elo ON models(arena_elo DESC);
CREATE INDEX IF NOT EXISTS idx_models_price ON models(input_price ASC);

CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_slug TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  input_price REAL,
  output_price REAL,
  source TEXT
);

CREATE INDEX IF NOT EXISTS idx_price_history_slug ON price_history(model_slug, recorded_at DESC);

CREATE TABLE IF NOT EXISTS site_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  badge_label TEXT DEFAULT 'Update',
  link_text TEXT,
  link_url TEXT,
  display_style TEXT DEFAULT 'top-bar',
  active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_site_updates_active ON site_updates(active, updated_at DESC);

-- Votes table (for /api/votes)
CREATE TABLE IF NOT EXISTS votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_slug TEXT NOT NULL,
  voter_ip TEXT,
  vote_type TEXT NOT NULL,     -- 'up' | 'down'
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_votes_model_slug ON votes(model_slug, created_at DESC);

CREATE TABLE IF NOT EXISTS kv_store (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

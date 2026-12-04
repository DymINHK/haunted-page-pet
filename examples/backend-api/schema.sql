-- Haunted Page Pet SQLite / Cloudflare D1 Schema

CREATE TABLE IF NOT EXISTS clicker_global (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  business_date TEXT NOT NULL,
  today_count INTEGER NOT NULL DEFAULT 0,
  yesterday_count INTEGER NOT NULL DEFAULT 0,
  total_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS clicker_users (
  user_id TEXT PRIMARY KEY,
  click_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_clicker_users_top ON clicker_users (click_count DESC);

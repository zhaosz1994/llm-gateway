import Database from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { dirname } from 'path';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS gate_channels (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT    NOT NULL UNIQUE,
    base_url        TEXT    NOT NULL,
    api_key         TEXT    NOT NULL DEFAULT '',
    default_model   TEXT    NOT NULL DEFAULT '',
    model_mapping   TEXT    NOT NULL DEFAULT '{}',
    is_active       INTEGER NOT NULL DEFAULT 1,
    weight          INTEGER NOT NULL DEFAULT 1,
    timeout_ms      INTEGER NOT NULL DEFAULT 30000,
    max_retries     INTEGER NOT NULL DEFAULT 2,
    priority        INTEGER NOT NULL DEFAULT 0,
    return_request_model INTEGER NOT NULL DEFAULT 0,
    auto_build_url  INTEGER NOT NULL DEFAULT 1,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now', '+8 hours')),
    updated_at      TEXT    NOT NULL DEFAULT (datetime('now', '+8 hours'))
);

CREATE INDEX IF NOT EXISTS idx_channels_active ON gate_channels(is_active);

CREATE TABLE IF NOT EXISTS gate_api_keys (
    id              TEXT    PRIMARY KEY,
    name            TEXT    NOT NULL,
    key_hash        TEXT    NOT NULL UNIQUE,
    key_prefix      TEXT    NOT NULL,
    key_full        TEXT    NOT NULL,
    is_active       INTEGER NOT NULL DEFAULT 1,
    rate_limit_rpm  INTEGER NOT NULL DEFAULT 60,
    rate_limit_tpm  INTEGER NOT NULL DEFAULT 100000,
    allowed_models  TEXT    NOT NULL DEFAULT '["*"]',
    expires_at      TEXT,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now', '+8 hours'))
);

CREATE INDEX IF NOT EXISTS idx_apikeys_hash ON gate_api_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_apikeys_active ON gate_api_keys(is_active);

CREATE TABLE IF NOT EXISTS gate_logs (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id          TEXT    NOT NULL,
    api_key_id          TEXT,
    target_channel      TEXT    NOT NULL,
    model_requested     TEXT    NOT NULL,
    model_actual        TEXT,
    prompt_tokens       INTEGER NOT NULL DEFAULT 0,
    completion_tokens   INTEGER NOT NULL DEFAULT 0,
    total_tokens        INTEGER NOT NULL DEFAULT 0,
    latency_ms          INTEGER NOT NULL DEFAULT 0,
    status_code         INTEGER NOT NULL DEFAULT 0,
    is_stream           INTEGER NOT NULL DEFAULT 0,
    error_message       TEXT,
    request_body        TEXT,
    response_body       TEXT,
    client_ip           TEXT,
    created_at          TEXT    NOT NULL DEFAULT (datetime('now', '+8 hours'))
);

CREATE INDEX IF NOT EXISTS idx_logs_channel ON gate_logs(target_channel);
CREATE INDEX IF NOT EXISTS idx_logs_status ON gate_logs(status_code);
CREATE INDEX IF NOT EXISTS idx_logs_created ON gate_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_logs_apikey ON gate_logs(api_key_id);

CREATE TABLE IF NOT EXISTS gate_stats_hourly (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    channel             TEXT    NOT NULL,
    time_bucket         TEXT    NOT NULL,
    total_requests      INTEGER NOT NULL DEFAULT 0,
    success_count       INTEGER NOT NULL DEFAULT 0,
    error_count         INTEGER NOT NULL DEFAULT 0,
    total_prompt_tokens INTEGER NOT NULL DEFAULT 0,
    total_output_tokens INTEGER NOT NULL DEFAULT 0,
    avg_latency_ms      REAL    NOT NULL DEFAULT 0,
    p50_latency_ms      REAL    NOT NULL DEFAULT 0,
    p99_latency_ms      REAL    NOT NULL DEFAULT 0,
    UNIQUE(channel, time_bucket)
);

CREATE INDEX IF NOT EXISTS idx_stats_hourly_bucket ON gate_stats_hourly(time_bucket);
CREATE INDEX IF NOT EXISTS idx_stats_hourly_channel ON gate_stats_hourly(channel);

CREATE TABLE IF NOT EXISTS gate_stats_daily (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    channel             TEXT    NOT NULL,
    time_bucket         TEXT    NOT NULL,
    total_requests      INTEGER NOT NULL DEFAULT 0,
    success_count       INTEGER NOT NULL DEFAULT 0,
    error_count         INTEGER NOT NULL DEFAULT 0,
    total_prompt_tokens INTEGER NOT NULL DEFAULT 0,
    total_output_tokens INTEGER NOT NULL DEFAULT 0,
    avg_latency_ms      REAL    NOT NULL DEFAULT 0,
    UNIQUE(channel, time_bucket)
);

CREATE INDEX IF NOT EXISTS idx_stats_daily_bucket ON gate_stats_daily(time_bucket);
`;

const SEED_SQL = `
INSERT OR IGNORE INTO gate_channels (name, base_url, api_key, default_model, is_active, priority) VALUES
    ('deepseek-api', 'https://api.deepseek.com', '', 'deepseek-chat', 1, 10),
    ('openai-api', 'https://api.openai.com', '', 'gpt-4o-mini', 1, 10),
    ('local-glm', 'http://127.0.0.1:8000', '', 'glm-5', 1, 20);
`;

export function initDatabase(config) {
  const dbPath = config.database.path;
  mkdirSync(dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);

  if (config.database.wal_mode) {
    db.pragma('journal_mode = WAL');
  }
  db.pragma(`busy_timeout = ${config.database.busy_timeout_ms}`);
  db.pragma('foreign_keys = ON');

  db.exec(SCHEMA_SQL);
  db.exec(SEED_SQL);

  try {
    db.exec(`ALTER TABLE gate_channels ADD COLUMN model_mapping TEXT NOT NULL DEFAULT '{}'`);
  } catch {}

  try {
    db.exec(`ALTER TABLE gate_api_keys ADD COLUMN key_full TEXT NOT NULL DEFAULT ''`);
  } catch {}

  try {
    db.exec(`ALTER TABLE gate_channels ADD COLUMN return_request_model INTEGER NOT NULL DEFAULT 0`);
  } catch {}

  try {
    db.exec(`ALTER TABLE gate_logs ADD COLUMN request_body TEXT`);
  } catch {}

  try {
    db.exec(`ALTER TABLE gate_logs ADD COLUMN response_body TEXT`);
  } catch {}

  try {
    db.exec(`ALTER TABLE gate_channels ADD COLUMN extra_headers TEXT NOT NULL DEFAULT '{}'`);
  } catch {}

  try {
    db.exec(`ALTER TABLE gate_channels ADD COLUMN protocol TEXT NOT NULL DEFAULT 'openai'`);
  } catch {}

  try {
    db.exec(`ALTER TABLE gate_channels ADD COLUMN supports_tool_calling INTEGER NOT NULL DEFAULT 1`);
  } catch {}

  try {
    db.exec(`ALTER TABLE gate_channels ADD COLUMN reasoning_strategy TEXT NOT NULL DEFAULT 'wrap'`);
  } catch {}

  try {
    db.exec(`ALTER TABLE gate_logs ADD COLUMN response_headers TEXT`);
  } catch {}

  try {
    db.exec(`ALTER TABLE gate_channels ADD COLUMN auto_build_url INTEGER NOT NULL DEFAULT 1`);
  } catch {}

  return db;
}

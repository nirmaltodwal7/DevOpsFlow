-- DevOpsFlow PostgreSQL Schema (Backward-Compatible, Idempotent)

CREATE TABLE IF NOT EXISTS deployments (
  id SERIAL PRIMARY KEY,
  revision INTEGER NOT NULL,
  service_name VARCHAR(100) NOT NULL,
  environment VARCHAR(32) NOT NULL,
  image_tag VARCHAR(128) NOT NULL,
  commit_sha VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  triggered_by VARCHAR(100) NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incidents (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  severity VARCHAR(16) NOT NULL,
  environment VARCHAR(32) NOT NULL,
  service_name VARCHAR(100) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'open',
  root_cause TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS rollbacks (
  id SERIAL PRIMARY KEY,
  environment VARCHAR(32) NOT NULL,
  service_name VARCHAR(100) NOT NULL,
  from_version VARCHAR(128) NOT NULL,
  to_version VARCHAR(128) NOT NULL,
  from_revision INTEGER NOT NULL,
  to_revision INTEGER NOT NULL,
  trigger_type VARCHAR(32) NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'completed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

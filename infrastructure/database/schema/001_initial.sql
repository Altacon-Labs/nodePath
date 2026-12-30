-- NodePath PostgreSQL Schema (Build 03)
-- Supports Stellar Mainnet/Testnet and EVM multi-chain event indexing.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ledger_checkpoints (
  network_id TEXT NOT NULL,
  stream_name TEXT NOT NULL,
  last_ledger BIGINT NOT NULL CHECK (last_ledger >= 0),
  cursor TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (network_id, stream_name)
);

CREATE TABLE IF NOT EXISTS accounts (
  network_id TEXT NOT NULL,
  address TEXT NOT NULL,
  first_seen_ledger BIGINT NOT NULL CHECK (first_seen_ledger >= 0),
  first_seen_at TIMESTAMPTZ NOT NULL,
  last_seen_ledger BIGINT NOT NULL CHECK (last_seen_ledger >= 0),
  last_seen_at TIMESTAMPTZ NOT NULL,
  tx_count BIGINT NOT NULL DEFAULT 0 CHECK (tx_count >= 0),
  PRIMARY KEY (network_id, address)
);

CREATE INDEX IF NOT EXISTS idx_accounts_last_seen
  ON accounts (network_id, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS transactions (
  network_id TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  ledger_sequence BIGINT NOT NULL CHECK (ledger_sequence >= 0),
  source_account TEXT NOT NULL,
  successful BOOLEAN NOT NULL DEFAULT TRUE,
  fee_charged_stroops BIGINT NOT NULL DEFAULT 0 CHECK (fee_charged_stroops >= 0),
  operation_count INTEGER NOT NULL DEFAULT 0 CHECK (operation_count >= 0),
  occurred_at TIMESTAMPTZ NOT NULL,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (network_id, tx_hash)
);

CREATE INDEX IF NOT EXISTS idx_transactions_ledger
  ON transactions (network_id, ledger_sequence DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_source_occurred
  ON transactions (network_id, source_account, occurred_at DESC);

CREATE TABLE IF NOT EXISTS contracts (
  network_id TEXT NOT NULL,
  contract_id TEXT NOT NULL,
  name TEXT,
  category TEXT,
  first_seen_ledger BIGINT NOT NULL CHECK (first_seen_ledger >= 0),
  first_seen_at TIMESTAMPTZ NOT NULL,
  last_seen_ledger BIGINT NOT NULL CHECK (last_seen_ledger >= 0),
  last_seen_at TIMESTAMPTZ NOT NULL,
  invocation_count BIGINT NOT NULL DEFAULT 0 CHECK (invocation_count >= 0),
  PRIMARY KEY (network_id, contract_id)
);

CREATE TABLE IF NOT EXISTS contract_events (
  event_id TEXT PRIMARY KEY,
  network_id TEXT NOT NULL,
  ledger_sequence BIGINT NOT NULL CHECK (ledger_sequence >= 0),
  tx_hash TEXT NOT NULL,
  event_index INTEGER NOT NULL CHECK (event_index >= 0),
  contract_id TEXT,
  wallet_address TEXT NOT NULL,
  kind TEXT NOT NULL,
  topic_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  value_xdr TEXT,
  occurred_at TIMESTAMPTZ NOT NULL,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_contract_events_identity UNIQUE (network_id, tx_hash, event_index)
);

CREATE INDEX IF NOT EXISTS idx_contract_events_contract_occurred
  ON contract_events (network_id, contract_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_contract_events_wallet_occurred
  ON contract_events (network_id, wallet_address, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_contract_events_ledger
  ON contract_events (network_id, ledger_sequence DESC);

CREATE TABLE IF NOT EXISTS protocols (
  id TEXT PRIMARY KEY,
  network_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  contract_id TEXT,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_protocols_network_slug UNIQUE (network_id, slug)
);

CREATE TABLE IF NOT EXISTS analytics_aggregates (
  network_id TEXT NOT NULL,
  scope_type TEXT NOT NULL,
  scope_id TEXT NOT NULL,
  granularity TEXT NOT NULL,
  bucket_start TIMESTAMPTZ NOT NULL,
  active_accounts BIGINT NOT NULL CHECK (active_accounts >= 0),
  new_accounts BIGINT NOT NULL CHECK (new_accounts >= 0),
  returning_accounts BIGINT NOT NULL CHECK (returning_accounts >= 0),
  tx_count BIGINT NOT NULL CHECK (tx_count >= 0),
  metrics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (network_id, scope_type, scope_id, granularity, bucket_start)
);

CREATE TABLE IF NOT EXISTS indexing_jobs (
  id TEXT PRIMARY KEY,
  network_id TEXT NOT NULL,
  job_type TEXT NOT NULL,
  start_ledger BIGINT NOT NULL CHECK (start_ledger >= 0),
  end_ledger BIGINT CHECK (end_ledger IS NULL OR end_ledger >= start_ledger),
  current_ledger BIGINT NOT NULL CHECK (current_ledger >= 0),
  status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_indexing_jobs_status
  ON indexing_jobs (network_id, status, updated_at DESC);

-- Rollback 001: Drop initial NodePath PostgreSQL tables

DROP TABLE IF EXISTS indexing_jobs;
DROP TABLE IF EXISTS analytics_aggregates;
DROP TABLE IF EXISTS protocols;
DROP TABLE IF EXISTS contract_events;
DROP TABLE IF EXISTS contracts;
DROP TABLE IF EXISTS transactions;
DROP TABLE IF EXISTS accounts;
DROP TABLE IF EXISTS ledger_checkpoints;

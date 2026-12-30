import {
  createNormalizedEvent,
  normalizeContract,
  normalizeNetwork,
  normalizeTxHash,
  normalizeWallet
} from '@nodepath/domain';
import {withTransaction, type DbExecutor, type DbPool} from '../config/index.ts';

export interface LedgerCheckpointInput {
  networkId: string;
  streamName: string;
  lastLedger: number;
  cursor?: string | null;
}

export interface LedgerCheckpointRow {
  network_id: string;
  stream_name: string;
  last_ledger: number;
  cursor: string | null;
  updated_at: string;
}

export interface AccountActivityInput {
  networkId: string;
  address: string;
  ledger: number;
  occurredAt: Date | number | string;
  txIncrement?: number;
}

export interface TransactionInput {
  networkId: string;
  txHash: string;
  ledger: number;
  sourceAccount: string;
  successful: boolean;
  feeChargedStroops: number;
  operationCount: number;
  occurredAt: Date | number | string;
}

export interface ContractInput {
  networkId: string;
  contractId: string;
  name?: string | null;
  category?: string | null;
  ledger: number;
  occurredAt: Date | number | string;
  invocationIncrement?: number;
}

export interface ContractEventInput {
  networkId: string;
  ledger: number;
  txHash: string;
  eventIndex: number;
  contractId?: string | null;
  walletAddress: string;
  kind: string;
  topic?: unknown[];
  valueXdr?: string | null;
  occurredAt: Date | number | string;
}

export interface ProtocolInput {
  id: string;
  networkId: string;
  slug: string;
  name: string;
  category: string;
  contractId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AnalyticsAggregateInput {
  networkId: string;
  scopeType: 'network' | 'protocol' | 'contract';
  scopeId: string;
  granularity: 'day' | 'week' | 'month';
  bucketStart: Date | number | string;
  activeAccounts: number;
  newAccounts: number;
  returningAccounts: number;
  txCount: number;
  metrics?: Record<string, unknown>;
}

export interface IndexingJobInput {
  id: string;
  networkId: string;
  jobType: 'live' | 'backfill';
  startLedger: number;
  endLedger?: number | null;
  currentLedger: number;
  status: 'pending' | 'running' | 'completed' | 'failed';
  errorMessage?: string | null;
}

function toIsoTimestamp(value: Date | number | string): string {
  const ms = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ms) || ms < 0) {
    throw new TypeError(`Invalid timestamp: ${String(value)}`);
  }
  return new Date(ms).toISOString();
}

function toMs(value: Date | number | string): number {
  const ms = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ms) || ms < 0) {
    throw new TypeError(`Invalid timestamp: ${String(value)}`);
  }
  return ms;
}

export function createRepositories(pool: DbPool) {
  return {
    async getCheckpoint(
      networkId: string,
      streamName: string,
      executor: DbExecutor = pool
    ): Promise<LedgerCheckpointRow | null> {
      const net = normalizeNetwork(networkId);
      const res = await executor.query<LedgerCheckpointRow>(
        'SELECT network_id, stream_name, last_ledger, cursor, updated_at FROM ledger_checkpoints WHERE network_id = $1 AND stream_name = $2;',
        [net.id, streamName]
      );
      return res.rows[0] ?? null;
    },

    async upsertCheckpoint(
      input: LedgerCheckpointInput,
      executor: DbExecutor = pool
    ): Promise<void> {
      const net = normalizeNetwork(input.networkId);
      if (!Number.isSafeInteger(input.lastLedger) || input.lastLedger < 0) {
        throw new TypeError('lastLedger must be a non-negative integer');
      }
      await executor.query(
        `INSERT INTO ledger_checkpoints (network_id, stream_name, last_ledger, cursor, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (network_id, stream_name) DO UPDATE SET
           last_ledger = GREATEST(ledger_checkpoints.last_ledger, EXCLUDED.last_ledger),
           cursor = COALESCE(EXCLUDED.cursor, ledger_checkpoints.cursor),
           updated_at = NOW();`,
        [net.id, input.streamName, input.lastLedger, input.cursor ?? null]
      );
    },

    async upsertAccounts(accounts: AccountActivityInput[], executor: DbExecutor = pool): Promise<number> {
      let count = 0;
      for (const item of accounts) {
        const net = normalizeNetwork(item.networkId);
        const addr = normalizeWallet(item.address, net.id);
        const occurredAt = toIsoTimestamp(item.occurredAt);
        const txInc = item.txIncrement ?? 1;
        await executor.query(
          `INSERT INTO accounts (network_id, address, first_seen_ledger, first_seen_at, last_seen_ledger, last_seen_at, tx_count)
           VALUES ($1, $2, $3, $4, $3, $4, $5)
           ON CONFLICT (network_id, address) DO UPDATE SET
             first_seen_ledger = LEAST(accounts.first_seen_ledger, EXCLUDED.first_seen_ledger),
             first_seen_at = LEAST(accounts.first_seen_at, EXCLUDED.first_seen_at),
             last_seen_ledger = GREATEST(accounts.last_seen_ledger, EXCLUDED.last_seen_ledger),
             last_seen_at = GREATEST(accounts.last_seen_at, EXCLUDED.last_seen_at),
             tx_count = accounts.tx_count + EXCLUDED.tx_count;`,
          [net.id, addr, item.ledger, occurredAt, txInc]
        );
        count++;
      }
      return count;
    },

    async upsertTransactions(txs: TransactionInput[], executor: DbExecutor = pool): Promise<number> {
      let inserted = 0;
      for (const tx of txs) {
        const net = normalizeNetwork(tx.networkId);
        const hash = normalizeTxHash(tx.txHash, net.id);
        const source = normalizeWallet(tx.sourceAccount, net.id);
        const occurredAt = toIsoTimestamp(tx.occurredAt);
        const res = await executor.query(
          `INSERT INTO transactions (network_id, tx_hash, ledger_sequence, source_account, successful, fee_charged_stroops, operation_count, occurred_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (network_id, tx_hash) DO NOTHING;`,
          [net.id, hash, tx.ledger, source, tx.successful, tx.feeChargedStroops, tx.operationCount, occurredAt]
        );
        inserted += res.rowCount;
      }
      return inserted;
    },

    async upsertContracts(contracts: ContractInput[], executor: DbExecutor = pool): Promise<number> {
      let count = 0;
      for (const item of contracts) {
        const net = normalizeNetwork(item.networkId);
        const contractId = normalizeContract(item.contractId, net.id);
        const occurredAt = toIsoTimestamp(item.occurredAt);
        const inc = item.invocationIncrement ?? 1;
        await executor.query(
          `INSERT INTO contracts (network_id, contract_id, name, category, first_seen_ledger, first_seen_at, last_seen_ledger, last_seen_at, invocation_count)
           VALUES ($1, $2, $3, $4, $5, $6, $5, $6, $7)
           ON CONFLICT (network_id, contract_id) DO UPDATE SET
             name = COALESCE(EXCLUDED.name, contracts.name),
             category = COALESCE(EXCLUDED.category, contracts.category),
             first_seen_ledger = LEAST(contracts.first_seen_ledger, EXCLUDED.first_seen_ledger),
             first_seen_at = LEAST(contracts.first_seen_at, EXCLUDED.first_seen_at),
             last_seen_ledger = GREATEST(contracts.last_seen_ledger, EXCLUDED.last_seen_ledger),
             last_seen_at = GREATEST(contracts.last_seen_at, EXCLUDED.last_seen_at),
             invocation_count = contracts.invocation_count + EXCLUDED.invocation_count;`,
          [net.id, contractId, item.name ?? null, item.category ?? null, item.ledger, occurredAt, inc]
        );
        count++;
      }
      return count;
    },

    async insertContractEvents(events: ContractEventInput[], executor: DbExecutor = pool): Promise<number> {
      let inserted = 0;
      for (const raw of events) {
        const normalized = createNormalizedEvent({
          chainId: raw.networkId,
          ledger: raw.ledger,
          transactionHash: raw.txHash,
          eventIndex: raw.eventIndex,
          contractId: raw.contractId ?? null,
          wallet: raw.walletAddress,
          kind: raw.kind,
          timestamp: toMs(raw.occurredAt)
        });
        const res = await executor.query(
          `INSERT INTO contract_events (event_id, network_id, ledger_sequence, tx_hash, event_index, contract_id, wallet_address, kind, topic_json, value_xdr, occurred_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
           ON CONFLICT (network_id, tx_hash, event_index) DO NOTHING;`,
          [
            normalized.id,
            normalized.networkId,
            normalized.ledger,
            normalized.transactionHash,
            normalized.eventIndex,
            normalized.contractId,
            normalized.wallet,
            normalized.kind,
            JSON.stringify(raw.topic ?? []),
            raw.valueXdr ?? null,
            new Date(normalized.timestamp).toISOString()
          ]
        );
        inserted += res.rowCount;
      }
      return inserted;
    },

    async upsertProtocol(input: ProtocolInput, executor: DbExecutor = pool): Promise<void> {
      const net = normalizeNetwork(input.networkId);
      const contractId = input.contractId ? normalizeContract(input.contractId, net.id) : null;
      await executor.query(
        `INSERT INTO protocols (id, network_id, slug, name, category, contract_id, metadata_json, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
         ON CONFLICT (network_id, slug) DO UPDATE SET
           name = EXCLUDED.name,
           category = EXCLUDED.category,
           contract_id = COALESCE(EXCLUDED.contract_id, protocols.contract_id),
           metadata_json = EXCLUDED.metadata_json,
           updated_at = NOW();`,
        [input.id, net.id, input.slug, input.name, input.category, contractId, JSON.stringify(input.metadata ?? {})]
      );
    },

    async upsertAnalyticsAggregate(input: AnalyticsAggregateInput, executor: DbExecutor = pool): Promise<void> {
      const net = normalizeNetwork(input.networkId);
      const bucketStart = toIsoTimestamp(input.bucketStart);
      await executor.query(
        `INSERT INTO analytics_aggregates (network_id, scope_type, scope_id, granularity, bucket_start, active_accounts, new_accounts, returning_accounts, tx_count, metrics_json, computed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, NOW())
         ON CONFLICT (network_id, scope_type, scope_id, granularity, bucket_start) DO UPDATE SET
           active_accounts = EXCLUDED.active_accounts,
           new_accounts = EXCLUDED.new_accounts,
           returning_accounts = EXCLUDED.returning_accounts,
           tx_count = EXCLUDED.tx_count,
           metrics_json = EXCLUDED.metrics_json,
           computed_at = NOW();`,
        [
          net.id,
          input.scopeType,
          input.scopeId,
          input.granularity,
          bucketStart,
          input.activeAccounts,
          input.newAccounts,
          input.returningAccounts,
          input.txCount,
          JSON.stringify(input.metrics ?? {})
        ]
      );
    },

    async upsertIndexingJob(input: IndexingJobInput, executor: DbExecutor = pool): Promise<void> {
      const net = normalizeNetwork(input.networkId);
      await executor.query(
        `INSERT INTO indexing_jobs (id, network_id, job_type, start_ledger, end_ledger, current_ledger, status, error_message, finished_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $7 IN ('completed', 'failed') THEN NOW() ELSE NULL END, NOW())
         ON CONFLICT (id) DO UPDATE SET
           current_ledger = EXCLUDED.current_ledger,
           status = EXCLUDED.status,
           error_message = EXCLUDED.error_message,
           finished_at = CASE WHEN EXCLUDED.status IN ('completed', 'failed') THEN NOW() ELSE indexing_jobs.finished_at END,
           updated_at = NOW();`,
        [
          input.id,
          net.id,
          input.jobType,
          input.startLedger,
          input.endLedger ?? null,
          input.currentLedger,
          input.status,
          input.errorMessage ?? null
        ]
      );
    },

    async persistLedgerBatch(
      batch: {
        checkpoint: LedgerCheckpointInput;
        transactions: TransactionInput[];
        events: ContractEventInput[];
      }
    ): Promise<{insertedTransactions: number; insertedEvents: number}> {
      return withTransaction(pool, async tx => {
        const insertedTransactions = await this.upsertTransactions(batch.transactions, tx);
        const insertedEvents = await this.insertContractEvents(batch.events, tx);
        await this.upsertCheckpoint(batch.checkpoint, tx);
        return {insertedTransactions, insertedEvents};
      });
    }
  };
}

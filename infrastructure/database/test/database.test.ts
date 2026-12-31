import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPgPool,
  createRepositories,
  getAppliedMigrations,
  loadMigrations,
  migrateDown,
  migrateUp,
  resolveDatabaseConfig,
  withTransaction,
  type DbConnection,
  type DbPool,
  type QueryResult
} from '../src/index.ts';

const G_ACCOUNT = 'G' + 'A'.repeat(55);
const C_CONTRACT = 'C' + 'B'.repeat(55);
const TX_HASH = 'a'.repeat(64);

function createMockPgPool(): DbPool & {
  readonly tables: Set<string>;
  readonly migrations: Map<string, {version: string; checksum: string; applied_at: string}>;
  readonly checkpoints: Map<string, {network_id: string; stream_name: string; last_ledger: number; cursor: string | null; updated_at: string}>;
  readonly transactions: Map<string, Record<string, unknown>>;
  readonly events: Map<string, Record<string, unknown>>;
} {
  const tables = new Set<string>();
  const migrations = new Map<string, {version: string; checksum: string; applied_at: string}>();
  const checkpoints = new Map<string, {network_id: string; stream_name: string; last_ledger: number; cursor: string | null; updated_at: string}>();
  const transactions = new Map<string, Record<string, unknown>>();
  const events = new Map<string, Record<string, unknown>>();

  let snapshot: {
    tables: Set<string>;
    migrations: Map<string, {version: string; checksum: string; applied_at: string}>;
    checkpoints: Map<string, {network_id: string; stream_name: string; last_ledger: number; cursor: string | null; updated_at: string}>;
    transactions: Map<string, Record<string, unknown>>;
    events: Map<string, Record<string, unknown>>;
  } | null = null;

  async function execute<T = Record<string, unknown>>(sql: string, params: readonly unknown[] = []): Promise<QueryResult<T>> {
    const normalized = sql.trim();

    if (normalized === 'BEGIN') {
      snapshot = {
        tables: new Set(tables),
        migrations: new Map(migrations),
        checkpoints: new Map(checkpoints),
        transactions: new Map(transactions),
        events: new Map(events)
      };
      return {rows: [], rowCount: 0};
    }
    if (normalized === 'COMMIT') {
      snapshot = null;
      return {rows: [], rowCount: 0};
    }
    if (normalized === 'ROLLBACK') {
      if (snapshot) {
        tables.clear();
        for (const t of snapshot.tables) tables.add(t);
        migrations.clear();
        for (const [k, v] of snapshot.migrations) migrations.set(k, v);
        checkpoints.clear();
        for (const [k, v] of snapshot.checkpoints) checkpoints.set(k, v);
        transactions.clear();
        for (const [k, v] of snapshot.transactions) transactions.set(k, v);
        events.clear();
        for (const [k, v] of snapshot.events) events.set(k, v);
        snapshot = null;
      }
      return {rows: [], rowCount: 0};
    }

    if (normalized.includes('CREATE TABLE IF NOT EXISTS')) {
      const matches = normalized.matchAll(/CREATE TABLE IF NOT EXISTS ([a-z_]+)/g);
      for (const m of matches) tables.add(m[1]);
      return {rows: [], rowCount: 0};
    }

    if (normalized.includes('DROP TABLE IF EXISTS')) {
      const matches = normalized.matchAll(/DROP TABLE IF EXISTS ([a-z_]+)/g);
      for (const m of matches) tables.delete(m[1]);
      return {rows: [], rowCount: 0};
    }

    if (normalized.startsWith('SELECT version, checksum, applied_at FROM schema_migrations')) {
      return {rows: [...migrations.values()] as T[], rowCount: migrations.size};
    }

    if (normalized.startsWith('INSERT INTO schema_migrations')) {
      const [version, checksum] = params as [string, string];
      migrations.set(version, {version, checksum, applied_at: new Date().toISOString()});
      return {rows: [], rowCount: 1};
    }

    if (normalized.startsWith('DELETE FROM schema_migrations')) {
      const [version] = params as [string];
      const existed = migrations.delete(version);
      return {rows: [], rowCount: existed ? 1 : 0};
    }

    if (normalized.startsWith('SELECT network_id, stream_name, last_ledger')) {
      const [networkId, streamName] = params as [string, string];
      const row = checkpoints.get(`${networkId}:${streamName}`);
      return {rows: (row ? [row] : []) as T[], rowCount: row ? 1 : 0};
    }

    if (normalized.startsWith('INSERT INTO ledger_checkpoints')) {
      const [networkId, streamName, lastLedger, cursor] = params as [string, string, number, string | null];
      const key = `${networkId}:${streamName}`;
      const existing = checkpoints.get(key);
      checkpoints.set(key, {
        network_id: networkId,
        stream_name: streamName,
        last_ledger: existing ? Math.max(existing.last_ledger, lastLedger) : lastLedger,
        cursor: cursor ?? existing?.cursor ?? null,
        updated_at: new Date().toISOString()
      });
      return {rows: [], rowCount: 1};
    }

    if (normalized.startsWith('INSERT INTO transactions')) {
      const [networkId, txHash, ledger, source, successful, fee, opCount, occurredAt] = params as [
        string, string, number, string, boolean, number, number, string
      ];
      const key = `${networkId}:${txHash}`;
      if (transactions.has(key)) return {rows: [], rowCount: 0};
      transactions.set(key, {networkId, txHash, ledger, source, successful, fee, opCount, occurredAt});
      return {rows: [], rowCount: 1};
    }

    if (normalized.startsWith('INSERT INTO contract_events')) {
      const [eventId, networkId, ledger, txHash, eventIndex, contractId, wallet, kind, topicJson, valueXdr, occurredAt] = params as [
        string, string, number, string, number, string | null, string, string, string, string | null, string
      ];
      const key = `${networkId}:${txHash}:${eventIndex}`;
      if (events.has(key)) return {rows: [], rowCount: 0};
      events.set(key, {eventId, networkId, ledger, txHash, eventIndex, contractId, wallet, kind, topicJson, valueXdr, occurredAt});
      return {rows: [], rowCount: 1};
    }

    throw new Error(`Unhandled SQL in mock pool: ${normalized.slice(0, 80)}`);
  }

  return {
    tables,
    migrations,
    checkpoints,
    transactions,
    events,
    query: execute,
    async connect(): Promise<DbConnection> {
      return {
        query: execute,
        release() {}
      };
    },
    async end() {}
  };
}

test('resolveDatabaseConfig validates PostgreSQL connection strings and pool settings', () => {
  const cfg = resolveDatabaseConfig({
    DATABASE_URL: 'postgresql://nodepath:nodepath@localhost:5432/nodepath?sslmode=require',
    PGPOOL_MAX: '20',
    PG_STATEMENT_TIMEOUT_MS: '15000'
  });
  assert.equal(cfg.maxConnections, 20);
  assert.equal(cfg.ssl, true);
  assert.equal(cfg.statementTimeoutMs, 15000);

  assert.throws(() => resolveDatabaseConfig({}));
  assert.throws(() => resolveDatabaseConfig({DATABASE_URL: 'mysql://localhost/db'}));
  assert.throws(() => resolveDatabaseConfig({DATABASE_URL: 'postgresql://localhost/db', PGPOOL_MAX: '0'}));
});

test('SQL migrations load, apply idempotently, detect checksum mismatch, and roll back cleanly', async () => {
  const migrations = await loadMigrations();
  assert.ok(migrations.length >= 2);
  assert.equal(migrations[0].version, '001_initial');
  assert.equal(migrations[1].version, '002_auth_workspaces');
  assert.ok(migrations[0].upSql.includes('uq_contract_events_identity'));

  const pool = createMockPgPool();
  const appliedFirst = await migrateUp(pool);
  assert.deepEqual(appliedFirst, ['001_initial', '002_auth_workspaces']);
  assert.ok(pool.tables.has('ledger_checkpoints'));
  assert.ok(pool.tables.has('contract_events'));
  assert.ok(pool.tables.has('indexing_jobs'));
  assert.ok(pool.tables.has('users'));
  assert.ok(pool.tables.has('workspace_api_keys'));

  const appliedSecond = await migrateUp(pool);
  assert.deepEqual(appliedSecond, []);

  const records = await getAppliedMigrations(pool);
  assert.equal(records.length, 2);

  pool.migrations.set('001_initial', {version: '001_initial', checksum: 'tampered', applied_at: new Date().toISOString()});
  await assert.rejects(() => migrateUp(pool), /Checksum mismatch/);

  pool.migrations.set('001_initial', {version: '001_initial', checksum: migrations[0].checksum, applied_at: new Date().toISOString()});
  const rolledBack = await migrateDown(pool, 2);
  assert.deepEqual(rolledBack, ['002_auth_workspaces', '001_initial']);
  assert.equal(pool.tables.has('contract_events'), false);
});

test('withTransaction rolls back partial writes on error', async () => {
  const pool = createMockPgPool();
  await migrateUp(pool);
  const repos = createRepositories(pool);

  await assert.rejects(
    () =>
      withTransaction(pool, async tx => {
        await repos.upsertCheckpoint({networkId: 'stellar:mainnet', streamName: 'soroban', lastLedger: 500}, tx);
        throw new Error('simulated crash');
      }),
    /simulated crash/
  );

  const checkpoint = await repos.getCheckpoint('stellar:mainnet', 'soroban');
  assert.equal(checkpoint, null);
});

test('repositories enforce idempotent writes and preserve checkpoints across restarts', async () => {
  const pool = createMockPgPool();
  await migrateUp(pool);
  const repos = createRepositories(pool);

  const batch = {
    checkpoint: {networkId: 'stellar:testnet', streamName: 'soroban-events', lastLedger: 61204832, cursor: 'cur_1'},
    transactions: [
      {
        networkId: 'stellar:testnet',
        txHash: TX_HASH,
        ledger: 61204832,
        sourceAccount: G_ACCOUNT.toLowerCase(),
        successful: true,
        feeChargedStroops: 100,
        operationCount: 1,
        occurredAt: '2026-12-01T00:00:00Z'
      }
    ],
    events: [
      {
        networkId: 'stellar:testnet',
        ledger: 61204832,
        txHash: TX_HASH,
        eventIndex: 0,
        contractId: C_CONTRACT.toLowerCase(),
        walletAddress: G_ACCOUNT.toLowerCase(),
        kind: 'contract_event',
        topic: ['transfer'],
        occurredAt: '2026-12-01T00:00:00Z'
      }
    ]
  };

  const first = await repos.persistLedgerBatch(batch);
  assert.deepEqual(first, {insertedTransactions: 1, insertedEvents: 1});

  // Simulated worker restart replaying the exact same ledger batch:
  const restartedRepos = createRepositories(pool);
  const replay = await restartedRepos.persistLedgerBatch(batch);
  assert.deepEqual(replay, {insertedTransactions: 0, insertedEvents: 0});
  assert.equal(pool.transactions.size, 1);
  assert.equal(pool.events.size, 1);

  const cp = await restartedRepos.getCheckpoint('stellar:testnet', 'soroban-events');
  assert.equal(cp?.last_ledger, 61204832);
  assert.equal(cp?.cursor, 'cur_1');
});

if (process.env.DATABASE_TEST_URL) {
  test('Live isolated PostgreSQL database migration and idempotent persistence', async () => {
    const config = resolveDatabaseConfig({DATABASE_URL: process.env.DATABASE_TEST_URL});
    const pool = await createPgPool(config);
    try {
      await migrateUp(pool);
      const repos = createRepositories(pool);
      const res = await repos.persistLedgerBatch({
        checkpoint: {networkId: 'stellar:testnet', streamName: 'ci-test', lastLedger: 100, cursor: 'c1'},
        transactions: [
          {
            networkId: 'stellar:testnet',
            txHash: TX_HASH,
            ledger: 100,
            sourceAccount: G_ACCOUNT,
            successful: true,
            feeChargedStroops: 100,
            operationCount: 1,
            occurredAt: '2026-12-01T00:00:00Z'
          }
        ],
        events: [
          {
            networkId: 'stellar:testnet',
            ledger: 100,
            txHash: TX_HASH,
            eventIndex: 0,
            contractId: C_CONTRACT,
            walletAddress: G_ACCOUNT,
            kind: 'contract_event',
            occurredAt: '2026-12-01T00:00:00Z'
          }
        ]
      });
      assert.equal(res.insertedTransactions, 1);
      assert.equal(res.insertedEvents, 1);
    } finally {
      await pool.end();
    }
  });
}

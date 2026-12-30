import type {IndexedActivityRecord} from '@nodepath/analytics-engine';
import type {DbPool} from '@nodepath/database';

export interface PageQuery {
  limit: number;
  offset: number;
  sort: 'asc' | 'desc';
}

export interface ApiDataStore {
  getNetworkOverview(networkId: string): Promise<{
    networkId: string;
    latestIndexedLedger: number | null;
    totalAccounts: number;
    totalTransactions: number;
    totalContracts: number;
    totalEvents: number;
    updatedAt: string | null;
  }>;
  getNetworkLedgers(
    networkId: string,
    page: PageQuery
  ): Promise<{
    total: number;
    items: Array<{
      ledgerSequence: number;
      txCount: number;
      successfulTxCount: number;
      totalFeeStroops: number;
      closedAt: string;
    }>;
  }>;
  getNetworkEvents(networkId: string, startMs: number, endMs: number): Promise<IndexedActivityRecord[]>;
  getAccount(
    networkId: string,
    address: string
  ): Promise<{
    networkId: string;
    address: string;
    firstSeenLedger: number;
    firstSeenAt: string;
    lastSeenLedger: number;
    lastSeenAt: string;
    txCount: number;
  } | null>;
  getAccountActivity(
    networkId: string,
    address: string,
    page: PageQuery
  ): Promise<{
    total: number;
    items: Array<{
      txHash: string;
      ledgerSequence: number;
      successful: boolean;
      feeChargedStroops: number;
      operationCount: number;
      occurredAt: string;
    }>;
  }>;
  getAccountEvents(networkId: string, address: string): Promise<IndexedActivityRecord[]>;
  getContract(
    networkId: string,
    contractId: string
  ): Promise<{
    networkId: string;
    contractId: string;
    name: string | null;
    category: string | null;
    firstSeenLedger: number;
    firstSeenAt: string;
    lastSeenLedger: number;
    lastSeenAt: string;
    invocationCount: number;
  } | null>;
  getContractEvents(
    networkId: string,
    contractId: string,
    page: PageQuery & {kind?: string}
  ): Promise<{
    total: number;
    items: Array<{
      eventId: string;
      ledgerSequence: number;
      txHash: string;
      eventIndex: number;
      walletAddress: string;
      kind: string;
      topic: unknown[];
      occurredAt: string;
    }>;
  }>;
  getContractActivityRecords(networkId: string, contractId: string): Promise<IndexedActivityRecord[]>;
  listProtocols(
    networkId: string,
    page: PageQuery & {category?: string}
  ): Promise<{
    total: number;
    items: Array<{
      id: string;
      networkId: string;
      slug: string;
      name: string;
      category: string;
      contractId: string | null;
      metadata: Record<string, unknown>;
    }>;
  }>;
  getProtocol(
    networkId: string,
    protocolIdOrSlug: string
  ): Promise<{
    id: string;
    networkId: string;
    slug: string;
    name: string;
    category: string;
    contractId: string | null;
    metadata: Record<string, unknown>;
  } | null>;
}

export function createPostgresApiDataStore(pool: DbPool): ApiDataStore {
  return {
    async getNetworkOverview(networkId) {
      const [cpRes, countsRes] = await Promise.all([
        pool.query<{last_ledger: number; updated_at: string}>(
          'SELECT MAX(last_ledger) AS last_ledger, MAX(updated_at) AS updated_at FROM ledger_checkpoints WHERE network_id = $1;',
          [networkId]
        ),
        pool.query<{accounts: string; transactions: string; contracts: string; events: string}>(
          `SELECT
             (SELECT COUNT(*) FROM accounts WHERE network_id = $1) AS accounts,
             (SELECT COUNT(*) FROM transactions WHERE network_id = $1) AS transactions,
             (SELECT COUNT(*) FROM contracts WHERE network_id = $1) AS contracts,
             (SELECT COUNT(*) FROM contract_events WHERE network_id = $1) AS events;`,
          [networkId]
        )
      ]);
      const cp = cpRes.rows[0];
      const counts = countsRes.rows[0];
      return {
        networkId,
        latestIndexedLedger: cp?.last_ledger !== null && cp?.last_ledger !== undefined ? Number(cp.last_ledger) : null,
        totalAccounts: Number(counts?.accounts || 0),
        totalTransactions: Number(counts?.transactions || 0),
        totalContracts: Number(counts?.contracts || 0),
        totalEvents: Number(counts?.events || 0),
        updatedAt: cp?.updated_at ?? null
      };
    },

    async getNetworkLedgers(networkId, page) {
      const orderDir = page.sort === 'asc' ? 'ASC' : 'DESC';
      const countRes = await pool.query<{total: string}>(
        'SELECT COUNT(DISTINCT ledger_sequence) AS total FROM transactions WHERE network_id = $1;',
        [networkId]
      );
      const rowsRes = await pool.query<{
        ledger_sequence: number;
        tx_count: string;
        successful_tx_count: string;
        total_fee: string;
        closed_at: string;
      }>(
        `SELECT
           ledger_sequence,
           COUNT(*) AS tx_count,
           SUM(CASE WHEN successful THEN 1 ELSE 0 END) AS successful_tx_count,
           SUM(fee_charged_stroops) AS total_fee,
           MAX(occurred_at) AS closed_at
         FROM transactions
         WHERE network_id = $1
         GROUP BY ledger_sequence
         ORDER BY ledger_sequence ${orderDir}
         LIMIT $2 OFFSET $3;`,
        [networkId, page.limit, page.offset]
      );

      return {
        total: Number(countRes.rows[0]?.total || 0),
        items: rowsRes.rows.map(r => ({
          ledgerSequence: Number(r.ledger_sequence),
          txCount: Number(r.tx_count),
          successfulTxCount: Number(r.successful_tx_count),
          totalFeeStroops: Number(r.total_fee),
          closedAt: r.closed_at
        }))
      };
    },

    async getNetworkEvents(networkId, startMs, endMs) {
      const res = await pool.query<{
        network_id: string;
        ledger_sequence: number;
        tx_hash: string;
        wallet_address: string;
        contract_id: string | null;
        kind: string;
        ts_ms: string;
      }>(
        `SELECT network_id, ledger_sequence, tx_hash, wallet_address, contract_id, kind,
                EXTRACT(EPOCH FROM occurred_at) * 1000 AS ts_ms
         FROM contract_events
         WHERE network_id = $1 AND occurred_at >= $2 AND occurred_at < $3
         ORDER BY occurred_at ASC;`,
        [networkId, new Date(startMs).toISOString(), new Date(endMs).toISOString()]
      );
      return res.rows.map(r => ({
        networkId: r.network_id,
        ledger: Number(r.ledger_sequence),
        txHash: r.tx_hash,
        wallet: r.wallet_address,
        contractId: r.contract_id,
        kind: r.kind,
        timestamp: Number(r.ts_ms)
      }));
    },

    async getAccount(networkId, address) {
      const res = await pool.query<{
        network_id: string;
        address: string;
        first_seen_ledger: number;
        first_seen_at: string;
        last_seen_ledger: number;
        last_seen_at: string;
        tx_count: string;
      }>(
        `SELECT network_id, address, first_seen_ledger, first_seen_at, last_seen_ledger, last_seen_at, tx_count
         FROM accounts
         WHERE network_id = $1 AND address = $2;`,
        [networkId, address]
      );
      const row = res.rows[0];
      if (!row) return null;
      return {
        networkId: row.network_id,
        address: row.address,
        firstSeenLedger: Number(row.first_seen_ledger),
        firstSeenAt: row.first_seen_at,
        lastSeenLedger: Number(row.last_seen_ledger),
        lastSeenAt: row.last_seen_at,
        txCount: Number(row.tx_count)
      };
    },

    async getAccountActivity(networkId, address, page) {
      const orderDir = page.sort === 'asc' ? 'ASC' : 'DESC';
      const countRes = await pool.query<{total: string}>(
        'SELECT COUNT(*) AS total FROM transactions WHERE network_id = $1 AND source_account = $2;',
        [networkId, address]
      );
      const rowsRes = await pool.query<{
        tx_hash: string;
        ledger_sequence: number;
        successful: boolean;
        fee_charged_stroops: string;
        operation_count: number;
        occurred_at: string;
      }>(
        `SELECT tx_hash, ledger_sequence, successful, fee_charged_stroops, operation_count, occurred_at
         FROM transactions
         WHERE network_id = $1 AND source_account = $2
         ORDER BY occurred_at ${orderDir}
         LIMIT $3 OFFSET $4;`,
        [networkId, address, page.limit, page.offset]
      );
      return {
        total: Number(countRes.rows[0]?.total || 0),
        items: rowsRes.rows.map(r => ({
          txHash: r.tx_hash,
          ledgerSequence: Number(r.ledger_sequence),
          successful: Boolean(r.successful),
          feeChargedStroops: Number(r.fee_charged_stroops),
          operationCount: Number(r.operation_count),
          occurredAt: r.occurred_at
        }))
      };
    },

    async getAccountEvents(networkId, address) {
      const res = await pool.query<{
        network_id: string;
        ledger_sequence: number;
        tx_hash: string;
        wallet_address: string;
        contract_id: string | null;
        kind: string;
        ts_ms: string;
      }>(
        `SELECT network_id, ledger_sequence, tx_hash, wallet_address, contract_id, kind,
                EXTRACT(EPOCH FROM occurred_at) * 1000 AS ts_ms
         FROM contract_events
         WHERE network_id = $1 AND wallet_address = $2
         ORDER BY occurred_at ASC;`,
        [networkId, address]
      );
      return res.rows.map(r => ({
        networkId: r.network_id,
        ledger: Number(r.ledger_sequence),
        txHash: r.tx_hash,
        wallet: r.wallet_address,
        contractId: r.contract_id,
        kind: r.kind,
        timestamp: Number(r.ts_ms)
      }));
    },

    async getContract(networkId, contractId) {
      const res = await pool.query<{
        network_id: string;
        contract_id: string;
        name: string | null;
        category: string | null;
        first_seen_ledger: number;
        first_seen_at: string;
        last_seen_ledger: number;
        last_seen_at: string;
        invocation_count: string;
      }>(
        `SELECT network_id, contract_id, name, category, first_seen_ledger, first_seen_at, last_seen_ledger, last_seen_at, invocation_count
         FROM contracts
         WHERE network_id = $1 AND contract_id = $2;`,
        [networkId, contractId]
      );
      const row = res.rows[0];
      if (!row) return null;
      return {
        networkId: row.network_id,
        contractId: row.contract_id,
        name: row.name,
        category: row.category,
        firstSeenLedger: Number(row.first_seen_ledger),
        firstSeenAt: row.first_seen_at,
        lastSeenLedger: Number(row.last_seen_ledger),
        lastSeenAt: row.last_seen_at,
        invocationCount: Number(row.invocation_count)
      };
    },

    async getContractEvents(networkId, contractId, page) {
      const orderDir = page.sort === 'asc' ? 'ASC' : 'DESC';
      const hasKind = Boolean(page.kind);
      const whereClause = hasKind
        ? 'WHERE network_id = $1 AND contract_id = $2 AND kind = $3'
        : 'WHERE network_id = $1 AND contract_id = $2';
      const baseParams = hasKind ? [networkId, contractId, page.kind] : [networkId, contractId];

      const countRes = await pool.query<{total: string}>(
        `SELECT COUNT(*) AS total FROM contract_events ${whereClause};`,
        baseParams
      );
      const rowsRes = await pool.query<{
        event_id: string;
        ledger_sequence: number;
        tx_hash: string;
        event_index: number;
        wallet_address: string;
        kind: string;
        topic_json: unknown[];
        occurred_at: string;
      }>(
        `SELECT event_id, ledger_sequence, tx_hash, event_index, wallet_address, kind, topic_json, occurred_at
         FROM contract_events
         ${whereClause}
         ORDER BY occurred_at ${orderDir}
         LIMIT $${baseParams.length + 1} OFFSET $${baseParams.length + 2};`,
        [...baseParams, page.limit, page.offset]
      );
      return {
        total: Number(countRes.rows[0]?.total || 0),
        items: rowsRes.rows.map(r => ({
          eventId: r.event_id,
          ledgerSequence: Number(r.ledger_sequence),
          txHash: r.tx_hash,
          eventIndex: Number(r.event_index),
          walletAddress: r.wallet_address,
          kind: r.kind,
          topic: Array.isArray(r.topic_json) ? r.topic_json : [],
          occurredAt: r.occurred_at
        }))
      };
    },

    async getContractActivityRecords(networkId, contractId) {
      const res = await pool.query<{
        network_id: string;
        ledger_sequence: number;
        tx_hash: string;
        wallet_address: string;
        contract_id: string | null;
        kind: string;
        ts_ms: string;
      }>(
        `SELECT network_id, ledger_sequence, tx_hash, wallet_address, contract_id, kind,
                EXTRACT(EPOCH FROM occurred_at) * 1000 AS ts_ms
         FROM contract_events
         WHERE network_id = $1 AND contract_id = $2
         ORDER BY occurred_at ASC;`,
        [networkId, contractId]
      );
      return res.rows.map(r => ({
        networkId: r.network_id,
        ledger: Number(r.ledger_sequence),
        txHash: r.tx_hash,
        wallet: r.wallet_address,
        contractId: r.contract_id,
        kind: r.kind,
        timestamp: Number(r.ts_ms)
      }));
    },

    async listProtocols(networkId, page) {
      const orderDir = page.sort === 'desc' ? 'DESC' : 'ASC';
      const hasCategory = Boolean(page.category);
      const where = hasCategory ? 'WHERE network_id = $1 AND category = $2' : 'WHERE network_id = $1';
      const baseParams = hasCategory ? [networkId, page.category] : [networkId];
      const countRes = await pool.query<{total: string}>(
        `SELECT COUNT(*) AS total FROM protocols ${where};`,
        baseParams
      );
      const rowsRes = await pool.query<{
        id: string;
        network_id: string;
        slug: string;
        name: string;
        category: string;
        contract_id: string | null;
        metadata_json: Record<string, unknown>;
      }>(
        `SELECT id, network_id, slug, name, category, contract_id, metadata_json
         FROM protocols
         ${where}
         ORDER BY name ${orderDir}
         LIMIT $${baseParams.length + 1} OFFSET $${baseParams.length + 2};`,
        [...baseParams, page.limit, page.offset]
      );
      return {
        total: Number(countRes.rows[0]?.total || 0),
        items: rowsRes.rows.map(r => ({
          id: r.id,
          networkId: r.network_id,
          slug: r.slug,
          name: r.name,
          category: r.category,
          contractId: r.contract_id,
          metadata: r.metadata_json || {}
        }))
      };
    },

    async getProtocol(networkId, protocolIdOrSlug) {
      const res = await pool.query<{
        id: string;
        network_id: string;
        slug: string;
        name: string;
        category: string;
        contract_id: string | null;
        metadata_json: Record<string, unknown>;
      }>(
        `SELECT id, network_id, slug, name, category, contract_id, metadata_json
         FROM protocols
         WHERE network_id = $1 AND (id = $2 OR slug = $2)
         LIMIT 1;`,
        [networkId, protocolIdOrSlug]
      );
      const r = res.rows[0];
      if (!r) return null;
      return {
        id: r.id,
        networkId: r.network_id,
        slug: r.slug,
        name: r.name,
        category: r.category,
        contractId: r.contract_id,
        metadata: r.metadata_json || {}
      };
    }
  };
}

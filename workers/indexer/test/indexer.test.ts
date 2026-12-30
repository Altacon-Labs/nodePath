import test from 'node:test';
import assert from 'node:assert/strict';
import {StellarTimeoutError} from '@nodepath/stellar-client';
import {
  buildLedgerBatch,
  computeIndexingLag,
  createIndexerEngine,
  detectLedgerGaps,
  type StellarSource
} from '../src/engine.ts';

const G_ACCOUNT = 'G' + 'A'.repeat(55);
const C_CONTRACT = 'C' + 'B'.repeat(55);
const TX_1 = 'a'.repeat(64);
const TX_2 = 'b'.repeat(64);
const noSleep = async () => {};

function createInMemoryIndexerRepos() {
  const checkpoints = new Map<string, {network_id: string; stream_name: string; last_ledger: number; cursor: string | null; updated_at: string}>();
  const txKeys = new Set<string>();
  const eventKeys = new Set<string>();
  const jobs = new Map<string, {status: string; currentLedger: number; errorMessage?: string | null}>();

  return {
    checkpoints,
    txKeys,
    eventKeys,
    jobs,
    async getCheckpoint(networkId: string, streamName: string) {
      return checkpoints.get(`${networkId}:${streamName}`) ?? null;
    },
    async upsertIndexingJob(input: {id: string; currentLedger: number; status: string; errorMessage?: string | null}) {
      jobs.set(input.id, {status: input.status, currentLedger: input.currentLedger, errorMessage: input.errorMessage});
    },
    async persistLedgerBatch(batch: {
      checkpoint: {networkId: string; streamName: string; lastLedger: number; cursor?: string | null};
      transactions: Array<{networkId: string; txHash: string}>;
      events: Array<{networkId: string; txHash: string; eventIndex: number}>;
    }) {
      let insertedTransactions = 0;
      let insertedEvents = 0;
      for (const tx of batch.transactions) {
        const key = `${tx.networkId}:${tx.txHash}`;
        if (!txKeys.has(key)) {
          txKeys.add(key);
          insertedTransactions++;
        }
      }
      for (const evt of batch.events) {
        const key = `${evt.networkId}:${evt.txHash}:${evt.eventIndex}`;
        if (!eventKeys.has(key)) {
          eventKeys.add(key);
          insertedEvents++;
        }
      }
      checkpoints.set(`${batch.checkpoint.networkId}:${batch.checkpoint.streamName}`, {
        network_id: batch.checkpoint.networkId,
        stream_name: batch.checkpoint.streamName,
        last_ledger: batch.checkpoint.lastLedger,
        cursor: batch.checkpoint.cursor ?? null,
        updated_at: new Date().toISOString()
      });
      return {insertedTransactions, insertedEvents};
    }
  };
}

test('detectLedgerGaps and computeIndexingLag detect missing ledgers and lag', () => {
  assert.deepEqual(detectLedgerGaps([100, 101, 102], 100), []);
  assert.deepEqual(detectLedgerGaps([102, 105], 100), [
    {fromLedger: 100, toLedger: 101},
    {fromLedger: 103, toLedger: 104}
  ]);
  assert.equal(computeIndexingLag(200, 195), 5);
  assert.equal(computeIndexingLag(200, null), 200);
});

test('buildLedgerBatch normalizes and deduplicates transactions and Soroban events', () => {
  const batch = buildLedgerBatch({
    networkId: 'stellar:testnet',
    horizonTransactions: [
      {id: TX_1, paging_token: '1', successful: true, hash: TX_1, ledger: 100, created_at: '2026-12-01T00:00:00Z', source_account: G_ACCOUNT.toLowerCase(), fee_charged: '100', max_fee: '100', operation_count: 1},
      {id: TX_1, paging_token: '1', successful: true, hash: TX_1, ledger: 100, created_at: '2026-12-01T00:00:00Z', source_account: G_ACCOUNT.toLowerCase(), fee_charged: '100', max_fee: '100', operation_count: 1}
    ],
    sorobanEvents: [
      {event: {type: 'contract', ledger: 100, ledgerClosedAt: '2026-12-01T00:00:00Z', contractId: C_CONTRACT.toLowerCase(), id: 'e1', pagingToken: 'p1', inSuccessfulContractCall: true, topic: [], value: 'AA==', txHash: TX_1}, eventIndex: 0},
      {event: {type: 'contract', ledger: 100, ledgerClosedAt: '2026-12-01T00:00:00Z', contractId: C_CONTRACT.toLowerCase(), id: 'e1', pagingToken: 'p1', inSuccessfulContractCall: true, topic: [], value: 'AA==', txHash: TX_1}, eventIndex: 0}
    ]
  });

  assert.equal(batch.transactions.length, 1);
  assert.equal(batch.duplicateTxCount, 1);
  assert.equal(batch.events.length, 1);
  assert.equal(batch.duplicateEventCount, 1);
  assert.equal(batch.accounts[0].address, G_ACCOUNT);
  assert.equal(batch.contracts[0].contractId, C_CONTRACT);
});

test('indexer engine ingests ledgers, recovers from transient RPC failures, and resumes from checkpoint', async () => {
  let latest = 103;
  let ledgerFetchAttempts = 0;

  const source: StellarSource = {
    networkId: 'stellar:testnet',
    async getLatestLedgerSequence() {
      return latest;
    },
    async fetchLedger(sequence) {
      if (sequence === 101 && ledgerFetchAttempts === 0) {
        ledgerFetchAttempts++;
        throw new StellarTimeoutError('Temporary Horizon timeout', 'horizon');
      }
      return {
        id: `l-${sequence}`,
        paging_token: String(sequence),
        hash: TX_1,
        sequence,
        successful_transaction_count: 1,
        failed_transaction_count: 0,
        operation_count: 1,
        closed_at: '2026-12-01T00:00:00Z',
        base_fee_in_stroops: 100,
        base_reserve_in_stroops: 5000000
      };
    },
    async fetchSorobanTransactions(startLedger, endLedger) {
      return startLedger <= 101 && endLedger >= 101
        ? [{status: 'SUCCESS', txHash: TX_1, ledger: 101, createdAt: 1767000000}]
        : [];
    },
    async fetchSorobanEvents(startLedger, endLedger) {
      return startLedger <= 101 && endLedger >= 101
        ? [{type: 'contract', ledger: 101, ledgerClosedAt: '2026-12-01T00:00:00Z', contractId: C_CONTRACT, id: 'e1', pagingToken: 'cur_101', inSuccessfulContractCall: true, topic: [], value: 'AA==', txHash: TX_1}]
        : [];
    }
  };

  const repos = createInMemoryIndexerRepos();
  const engine = createIndexerEngine({source, repos, batchSize: 2, sleep: noSleep});

  const firstSync = await engine.syncOnce({fallbackStartLedger: 100});
  assert.equal(firstSync.synced, true);
  assert.equal(firstSync.lastPersistedLedger, 101);
  assert.equal(firstSync.lagLedgers, 2);
  assert.equal(ledgerFetchAttempts, 1);

  const secondSync = await engine.syncOnce({fallbackStartLedger: 100});
  assert.equal(secondSync.synced, true);
  assert.equal(secondSync.lastPersistedLedger, 103);
  assert.equal(secondSync.lagLedgers, 0);

  // Already caught up:
  const idleSync = await engine.syncOnce({fallbackStartLedger: 100});
  assert.equal(idleSync.synced, false);
  assert.equal(idleSync.lagLedgers, 0);
});

test('backfill processes historical ranges in batches and tracks job completion', async () => {
  const source: StellarSource = {
    networkId: 'stellar:mainnet',
    async getLatestLedgerSequence() {
      return 205;
    },
    async fetchLedger(sequence) {
      return {
        id: `l-${sequence}`,
        paging_token: String(sequence),
        hash: TX_2,
        sequence,
        successful_transaction_count: 1,
        failed_transaction_count: 0,
        operation_count: 1,
        closed_at: '2026-12-01T00:00:00Z',
        base_fee_in_stroops: 100,
        base_reserve_in_stroops: 5000000
      };
    },
    async fetchSorobanTransactions(startLedger) {
      return [{status: 'SUCCESS', txHash: startLedger.toString(16).padStart(64, '0'), ledger: startLedger, createdAt: 1767000000}];
    },
    async fetchSorobanEvents() {
      return [];
    }
  };

  const repos = createInMemoryIndexerRepos();
  const engine = createIndexerEngine({source, repos, batchSize: 2, sleep: noSleep});
  const result = await engine.backfill({jobId: 'backfill-1', startLedger: 200, endLedger: 204});

  assert.equal(result.batchesProcessed, 3);
  assert.equal(result.totalTransactions, 3);
  assert.equal(repos.jobs.get('backfill-1')?.status, 'completed');
  assert.equal(repos.jobs.get('backfill-1')?.currentLedger, 204);
});

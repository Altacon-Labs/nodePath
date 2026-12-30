import type {ContractEventInput, LedgerCheckpointInput, TransactionInput} from '@nodepath/database';
import {collectLedgerRange} from '../collectors/index.ts';
import {buildLedgerBatch, normalizeSorobanTransaction} from '../normalizers/index.ts';
import type {LedgerGap} from '../checkpoint/index.ts';
import type {StellarSource} from '../sources/index.ts';

export interface IndexerRepositories {
  persistLedgerBatch(batch: {
    checkpoint: LedgerCheckpointInput;
    transactions: TransactionInput[];
    events: ContractEventInput[];
  }): Promise<{insertedTransactions: number; insertedEvents: number}>;
}

export interface ProcessRangeResult {
  startLedger: number;
  endLedger: number;
  insertedTransactions: number;
  insertedEvents: number;
  duplicateTxCount: number;
  duplicateEventCount: number;
  gaps: LedgerGap[];
}

export async function processLedgerRange({
  source,
  repos,
  networkId,
  streamName = 'stellar-ledgers',
  startLedger,
  endLedger,
  contractIds,
  fallbackWallet = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  signal,
  sleep
}: {
  source: StellarSource;
  repos: IndexerRepositories;
  networkId: string;
  streamName?: string;
  startLedger: number;
  endLedger: number;
  contractIds?: string[];
  fallbackWallet?: string;
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
}): Promise<ProcessRangeResult> {
  const collected = await collectLedgerRange({
    source,
    startLedger,
    endLedger,
    contractIds,
    signal,
    sleep
  });

  const batch = buildLedgerBatch({
    networkId,
    sorobanEvents: collected.sorobanEvents.map((event, idx) => ({
      event,
      eventIndex: idx,
      walletAddress: fallbackWallet
    })),
    fallbackWallet
  });

  const seenTx = new Set(batch.transactions.map(t => t.txHash));
  let duplicateTxCount = batch.duplicateTxCount;

  for (const stx of collected.sorobanTransactions) {
    const normalized = normalizeSorobanTransaction(networkId, stx, fallbackWallet);
    if (seenTx.has(normalized.txHash)) {
      duplicateTxCount++;
      continue;
    }
    seenTx.add(normalized.txHash);
    batch.transactions.push(normalized);
  }

  const lastCursor = collected.sorobanEvents.at(-1)?.pagingToken ?? null;
  const persisted = await repos.persistLedgerBatch({
    checkpoint: {
      networkId,
      streamName,
      lastLedger: endLedger,
      cursor: lastCursor
    },
    transactions: batch.transactions,
    events: batch.events
  });

  return {
    startLedger,
    endLedger,
    insertedTransactions: persisted.insertedTransactions,
    insertedEvents: persisted.insertedEvents,
    duplicateTxCount,
    duplicateEventCount: batch.duplicateEventCount,
    gaps: collected.gaps
  };
}

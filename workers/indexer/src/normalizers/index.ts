import {normalizeContract, normalizeTxHash, normalizeWallet} from '@nodepath/domain';
import type {
  AccountActivityInput,
  ContractEventInput,
  ContractInput,
  TransactionInput
} from '@nodepath/database';
import type {HorizonTransaction, SorobanEvent, SorobanTransactionInfo} from '@nodepath/stellar-client';

export interface NormalizedLedgerBatch {
  transactions: TransactionInput[];
  events: ContractEventInput[];
  accounts: AccountActivityInput[];
  contracts: ContractInput[];
  duplicateTxCount: number;
  duplicateEventCount: number;
}

export function normalizeHorizonTransaction(
  networkId: string,
  tx: HorizonTransaction
): TransactionInput {
  return {
    networkId,
    txHash: normalizeTxHash(tx.hash, networkId),
    ledger: tx.ledger,
    sourceAccount: normalizeWallet(tx.source_account, networkId),
    successful: Boolean(tx.successful),
    feeChargedStroops: Number(tx.fee_charged || 0),
    operationCount: tx.operation_count ?? 0,
    occurredAt: tx.created_at
  };
}

export function normalizeSorobanTransaction(
  networkId: string,
  tx: SorobanTransactionInfo,
  sourceAccountFallback: string
): TransactionInput {
  return {
    networkId,
    txHash: normalizeTxHash(tx.txHash, networkId),
    ledger: tx.ledger,
    sourceAccount: normalizeWallet(sourceAccountFallback, networkId),
    successful: tx.status === 'SUCCESS',
    feeChargedStroops: 0,
    operationCount: 1,
    occurredAt: tx.createdAt * 1000
  };
}

export function normalizeSorobanEvent(
  networkId: string,
  event: SorobanEvent,
  eventIndex: number,
  walletAddress: string
): ContractEventInput {
  return {
    networkId,
    ledger: event.ledger,
    txHash: normalizeTxHash(event.txHash || event.id.slice(0, 64).padEnd(64, '0'), networkId),
    eventIndex,
    contractId: event.contractId ? normalizeContract(event.contractId, networkId) : null,
    walletAddress: normalizeWallet(walletAddress, networkId),
    kind: event.type || 'contract',
    topic: event.topic || [],
    valueXdr: event.value ?? null,
    occurredAt: event.ledgerClosedAt
  };
}

export function buildLedgerBatch({
  networkId,
  horizonTransactions = [],
  sorobanEvents = [],
  fallbackWallet = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
}: {
  networkId: string;
  horizonTransactions?: HorizonTransaction[];
  sorobanEvents?: Array<{event: SorobanEvent; eventIndex: number; walletAddress?: string}>;
  fallbackWallet?: string;
}): NormalizedLedgerBatch {
  const seenTxs = new Set<string>();
  const seenEvents = new Set<string>();
  const transactions: TransactionInput[] = [];
  const events: ContractEventInput[] = [];
  const accountMap = new Map<string, AccountActivityInput>();
  const contractMap = new Map<string, ContractInput>();
  let duplicateTxCount = 0;
  let duplicateEventCount = 0;

  for (const htx of horizonTransactions) {
    const normalized = normalizeHorizonTransaction(networkId, htx);
    if (seenTxs.has(normalized.txHash)) {
      duplicateTxCount++;
      continue;
    }
    seenTxs.add(normalized.txHash);
    transactions.push(normalized);

    const existingAcc = accountMap.get(normalized.sourceAccount);
    if (existingAcc) {
      existingAcc.txIncrement = (existingAcc.txIncrement ?? 1) + 1;
      existingAcc.ledger = Math.max(existingAcc.ledger, normalized.ledger);
    } else {
      accountMap.set(normalized.sourceAccount, {
        networkId,
        address: normalized.sourceAccount,
        ledger: normalized.ledger,
        occurredAt: normalized.occurredAt,
        txIncrement: 1
      });
    }
  }

  for (const item of sorobanEvents) {
    const wallet = item.walletAddress || fallbackWallet;
    const normalized = normalizeSorobanEvent(networkId, item.event, item.eventIndex, wallet);
    const eventKey = `${normalized.txHash}:${normalized.eventIndex}`;
    if (seenEvents.has(eventKey)) {
      duplicateEventCount++;
      continue;
    }
    seenEvents.add(eventKey);
    events.push(normalized);

    if (normalized.contractId) {
      const existingContract = contractMap.get(normalized.contractId);
      if (existingContract) {
        existingContract.invocationIncrement = (existingContract.invocationIncrement ?? 1) + 1;
        existingContract.ledger = Math.max(existingContract.ledger, normalized.ledger);
      } else {
        contractMap.set(normalized.contractId, {
          networkId,
          contractId: normalized.contractId,
          ledger: normalized.ledger,
          occurredAt: normalized.occurredAt,
          invocationIncrement: 1
        });
      }
    }
  }

  return {
    transactions,
    events,
    accounts: [...accountMap.values()],
    contracts: [...contractMap.values()],
    duplicateTxCount,
    duplicateEventCount
  };
}

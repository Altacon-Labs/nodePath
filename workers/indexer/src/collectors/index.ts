import type {HorizonLedger, SorobanEvent, SorobanTransactionInfo} from '@nodepath/stellar-client';
import {detectLedgerGaps, type LedgerGap} from '../checkpoint/index.ts';
import {runWithRecovery} from '../recovery/index.ts';
import type {StellarSource} from '../sources/index.ts';

export interface CollectedRange {
  startLedger: number;
  endLedger: number;
  ledgers: HorizonLedger[];
  sorobanTransactions: SorobanTransactionInfo[];
  sorobanEvents: SorobanEvent[];
  gaps: LedgerGap[];
}

export async function collectLedgerRange({
  source,
  startLedger,
  endLedger,
  contractIds,
  signal,
  sleep
}: {
  source: StellarSource;
  startLedger: number;
  endLedger: number;
  contractIds?: string[];
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
}): Promise<CollectedRange> {
  if (!Number.isSafeInteger(startLedger) || startLedger < 1 || endLedger < startLedger) {
    throw new RangeError(`Invalid ledger range [${startLedger}, ${endLedger}]`);
  }

  const ledgers: HorizonLedger[] = [];
  for (let seq = startLedger; seq <= endLedger; seq++) {
    const ledger = await runWithRecovery({
      fn: () => source.fetchLedger(seq),
      signal,
      sleep
    });
    ledgers.push(ledger);
  }

  const sorobanTransactions = await runWithRecovery({
    fn: () => source.fetchSorobanTransactions(startLedger, endLedger),
    signal,
    sleep
  });

  const sorobanEvents = await runWithRecovery({
    fn: () => source.fetchSorobanEvents(startLedger, endLedger, contractIds),
    signal,
    sleep
  });

  const gaps = detectLedgerGaps(
    ledgers.map(l => l.sequence),
    startLedger
  );

  return {
    startLedger,
    endLedger,
    ledgers,
    sorobanTransactions,
    sorobanEvents,
    gaps
  };
}

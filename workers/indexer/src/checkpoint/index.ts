import type {LedgerCheckpointRow} from '@nodepath/database';

export interface LedgerGap {
  fromLedger: number;
  toLedger: number;
}

export function detectLedgerGaps(sequences: number[], expectedStart?: number): LedgerGap[] {
  if (!sequences.length) return [];
  const sorted = [...new Set(sequences)].sort((a, b) => a - b);
  const gaps: LedgerGap[] = [];

  if (expectedStart !== undefined && sorted[0] > expectedStart) {
    gaps.push({fromLedger: expectedStart, toLedger: sorted[0] - 1});
  }

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] > sorted[i - 1] + 1) {
      gaps.push({fromLedger: sorted[i - 1] + 1, toLedger: sorted[i] - 1});
    }
  }
  return gaps;
}

export function computeIndexingLag(latestLedger: number, lastPersistedLedger: number | null): number {
  if (lastPersistedLedger === null) return latestLedger;
  return Math.max(0, latestLedger - lastPersistedLedger);
}

export interface CheckpointStore {
  getCheckpoint(networkId: string, streamName: string): Promise<LedgerCheckpointRow | null>;
}

export function createCheckpointManager({
  repos,
  networkId,
  streamName = 'stellar-ledgers'
}: {
  repos: CheckpointStore;
  networkId: string;
  streamName?: string;
}) {
  return {
    async loadResumeLedger(fallbackStartLedger: number): Promise<{lastLedger: number | null; nextLedger: number; cursor: string | null}> {
      const cp = await repos.getCheckpoint(networkId, streamName);
      if (!cp) {
        return {lastLedger: null, nextLedger: fallbackStartLedger, cursor: null};
      }
      return {
        lastLedger: cp.last_ledger,
        nextLedger: cp.last_ledger + 1,
        cursor: cp.cursor
      };
    }
  };
}

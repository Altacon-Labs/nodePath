import {computeIndexingLag, createCheckpointManager} from './checkpoint/index.ts';
import {runBackfill, type BackfillJobStore} from './backfill/index.ts';
import {processLedgerRange, type IndexerRepositories} from './processors/index.ts';
import type {StellarSource} from './sources/index.ts';
import type {LedgerCheckpointRow} from '@nodepath/database';

export * from './sources/index.ts';
export * from './normalizers/index.ts';
export * from './checkpoint/index.ts';
export * from './collectors/index.ts';
export * from './processors/index.ts';
export * from './backfill/index.ts';
export * from './recovery/index.ts';

export interface IndexerStatus {
  networkId: string;
  streamName: string;
  lastPersistedLedger: number | null;
  latestLedger: number | null;
  lagLedgers: number | null;
  running: boolean;
}

export function createIndexerEngine({
  source,
  repos,
  streamName = 'stellar-ledgers',
  batchSize = 25,
  contractIds,
  sleep
}: {
  source: StellarSource;
  repos: IndexerRepositories &
    BackfillJobStore & {
      getCheckpoint(networkId: string, streamName: string): Promise<LedgerCheckpointRow | null>;
    };
  streamName?: string;
  batchSize?: number;
  contractIds?: string[];
  sleep?: (ms: number) => Promise<void>;
}) {
  const networkId = source.networkId;
  const checkpointManager = createCheckpointManager({repos, networkId, streamName});

  let lastPersistedLedger: number | null = null;
  let latestLedger: number | null = null;
  let running = false;

  return {
    getStatus(): IndexerStatus {
      return {
        networkId,
        streamName,
        lastPersistedLedger,
        latestLedger,
        lagLedgers: latestLedger !== null ? computeIndexingLag(latestLedger, lastPersistedLedger) : null,
        running
      };
    },

    async syncOnce({fallbackStartLedger, signal}: {fallbackStartLedger?: number; signal?: AbortSignal} = {}) {
      latestLedger = await source.getLatestLedgerSequence();
      const resume = await checkpointManager.loadResumeLedger(fallbackStartLedger ?? latestLedger);
      lastPersistedLedger = resume.lastLedger;

      if (resume.nextLedger > latestLedger) {
        return {synced: false, lagLedgers: 0, latestLedger, lastPersistedLedger};
      }

      const targetEnd = Math.min(latestLedger, resume.nextLedger + batchSize - 1);
      const result = await processLedgerRange({
        source,
        repos,
        networkId,
        streamName,
        startLedger: resume.nextLedger,
        endLedger: targetEnd,
        contractIds,
        signal,
        sleep
      });
      lastPersistedLedger = targetEnd;

      return {
        synced: true,
        result,
        lagLedgers: computeIndexingLag(latestLedger, lastPersistedLedger),
        latestLedger,
        lastPersistedLedger
      };
    },

    async backfill({
      jobId,
      startLedger,
      endLedger,
      signal
    }: {
      jobId: string;
      startLedger: number;
      endLedger: number;
      signal?: AbortSignal;
    }) {
      running = true;
      try {
        return await runBackfill({
          jobId,
          networkId,
          startLedger,
          endLedger,
          batchSize,
          jobStore: repos,
          signal,
          processBatch: (from, to) =>
            processLedgerRange({
              source,
              repos,
              networkId,
              streamName,
              startLedger: from,
              endLedger: to,
              contractIds,
              signal,
              sleep
            })
        });
      } finally {
        running = false;
      }
    }
  };
}

import type {IndexingJobInput} from '@nodepath/database';
import type {ProcessRangeResult} from '../processors/index.ts';

export interface BackfillJobStore {
  upsertIndexingJob(input: IndexingJobInput): Promise<void>;
}

export interface BackfillResult {
  jobId: string;
  startLedger: number;
  endLedger: number;
  batchesProcessed: number;
  totalTransactions: number;
  totalEvents: number;
}

export async function runBackfill({
  jobId,
  networkId,
  startLedger,
  endLedger,
  batchSize = 25,
  jobStore,
  processBatch,
  signal,
  onProgress
}: {
  jobId: string;
  networkId: string;
  startLedger: number;
  endLedger: number;
  batchSize?: number;
  jobStore?: BackfillJobStore;
  processBatch: (fromLedger: number, toLedger: number) => Promise<ProcessRangeResult>;
  signal?: AbortSignal;
  onProgress?: (progress: {currentLedger: number; endLedger: number; result: ProcessRangeResult}) => void;
}): Promise<BackfillResult> {
  if (!Number.isSafeInteger(startLedger) || startLedger < 1 || endLedger < startLedger) {
    throw new RangeError(`Invalid backfill range [${startLedger}, ${endLedger}]`);
  }
  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new RangeError('batchSize must be a positive integer');
  }

  let batchesProcessed = 0;
  let totalTransactions = 0;
  let totalEvents = 0;
  let current = startLedger;

  await jobStore?.upsertIndexingJob({
    id: jobId,
    networkId,
    jobType: 'backfill',
    startLedger,
    endLedger,
    currentLedger: startLedger,
    status: 'running'
  });

  try {
    while (current <= endLedger) {
      if (signal?.aborted) {
        throw new Error('Backfill aborted');
      }
      const batchEnd = Math.min(endLedger, current + batchSize - 1);
      const result = await processBatch(current, batchEnd);
      batchesProcessed++;
      totalTransactions += result.insertedTransactions;
      totalEvents += result.insertedEvents;

      await jobStore?.upsertIndexingJob({
        id: jobId,
        networkId,
        jobType: 'backfill',
        startLedger,
        endLedger,
        currentLedger: batchEnd,
        status: batchEnd >= endLedger ? 'completed' : 'running'
      });

      onProgress?.({currentLedger: batchEnd, endLedger, result});
      current = batchEnd + 1;
    }

    return {
      jobId,
      startLedger,
      endLedger,
      batchesProcessed,
      totalTransactions,
      totalEvents
    };
  } catch (error) {
    await jobStore?.upsertIndexingJob({
      id: jobId,
      networkId,
      jobType: 'backfill',
      startLedger,
      endLedger,
      currentLedger: Math.max(startLedger, current - 1),
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
}

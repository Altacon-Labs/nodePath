import {percentChange, type Granularity, type IndexedActivityRecord} from '../metrics/index.ts';
import {computeRetentionReport, type RetentionReport} from '../retention/index.ts';
import {computeWalletMetrics, type WalletTimeBucket} from '../wallet/index.ts';

export interface ProtocolMetricsResult {
  contractId: string;
  startMs: number;
  endMs: number;
  invocationCount: number;
  previousInvocationCount: number | null;
  invocationGrowthPct: number | null;
  uniqueAccounts: number;
  newCallers: number;
  returningCallers: number;
  series: WalletTimeBucket[];
  retention: RetentionReport;
}

export function computeProtocolMetrics(
  events: IndexedActivityRecord[],
  {
    contractId,
    startMs,
    endMs,
    granularity = 'day',
    hasPriorCoverage = true,
    observationEndMs
  }: {
    contractId: string;
    startMs: number;
    endMs: number;
    granularity?: Granularity;
    hasPriorCoverage?: boolean;
    observationEndMs?: number;
  }
): ProtocolMetricsResult {
  const scoped = events.filter(e => e.contractId === contractId);
  const walletMetrics = computeWalletMetrics(scoped, {startMs, endMs, granularity, hasPriorCoverage});

  const windowSpan = endMs - startMs;
  const prevStart = startMs - windowSpan;
  const prevInvocations = scoped.filter(e => e.timestamp >= prevStart && e.timestamp < startMs).length;
  const previousInvocationCount = hasPriorCoverage ? prevInvocations : null;

  return {
    contractId,
    startMs,
    endMs,
    invocationCount: walletMetrics.txCount,
    previousInvocationCount,
    invocationGrowthPct: percentChange(walletMetrics.txCount, previousInvocationCount),
    uniqueAccounts: walletMetrics.activeAccounts,
    newCallers: walletMetrics.newAccounts,
    returningCallers: walletMetrics.returningAccounts,
    series: walletMetrics.series,
    retention: computeRetentionReport(scoped, {granularity: 'week', observationEndMs})
  };
}

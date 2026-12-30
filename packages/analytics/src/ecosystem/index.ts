import {percentChange, type Granularity, type IndexedActivityRecord} from '../metrics/index.ts';
import {computeWalletMetrics, type WalletTimeBucket} from '../wallet/index.ts';

export interface ContractDistributionRow {
  contractId: string;
  invocations: number;
  uniqueAccounts: number;
  sharePct: number;
}

export interface EcosystemMetricsResult {
  startMs: number;
  endMs: number;
  totalEvents: number;
  activeAccounts: number;
  newAccounts: number;
  returningAccounts: number;
  activeContracts: number;
  accountGrowthPct: number | null;
  series: WalletTimeBucket[];
  contractDistribution: ContractDistributionRow[];
}

export function computeEcosystemMetrics(
  events: IndexedActivityRecord[],
  {
    startMs,
    endMs,
    granularity = 'day',
    hasPriorCoverage = true
  }: {
    startMs: number;
    endMs: number;
    granularity?: Granularity;
    hasPriorCoverage?: boolean;
  }
): EcosystemMetricsResult {
  const walletMetrics = computeWalletMetrics(events, {startMs, endMs, granularity, hasPriorCoverage});
  const contractMap = new Map<string, {invocations: number; accounts: Set<string>}>();

  let totalContractEvents = 0;
  for (const e of events) {
    if (e.timestamp < startMs || e.timestamp >= endMs || !e.contractId) continue;
    totalContractEvents++;
    const entry = contractMap.get(e.contractId);
    if (entry) {
      entry.invocations++;
      entry.accounts.add(e.wallet);
    } else {
      contractMap.set(e.contractId, {invocations: 1, accounts: new Set([e.wallet])});
    }
  }

  const contractDistribution: ContractDistributionRow[] = [...contractMap.entries()]
    .map(([contractId, data]) => ({
      contractId,
      invocations: data.invocations,
      uniqueAccounts: data.accounts.size,
      sharePct: totalContractEvents ? Math.round((data.invocations / totalContractEvents) * 1000) / 10 : 0
    }))
    .sort((a, b) => b.invocations - a.invocations || a.contractId.localeCompare(b.contractId));

  return {
    startMs,
    endMs,
    totalEvents: walletMetrics.txCount,
    activeAccounts: walletMetrics.activeAccounts,
    newAccounts: walletMetrics.newAccounts,
    returningAccounts: walletMetrics.returningAccounts,
    activeContracts: contractMap.size,
    accountGrowthPct: percentChange(walletMetrics.activeAccounts, walletMetrics.previousActiveAccounts),
    series: walletMetrics.series,
    contractDistribution
  };
}

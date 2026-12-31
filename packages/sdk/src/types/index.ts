export type StellarNetwork = 'mainnet' | 'testnet';
export type Granularity = 'day' | 'week' | 'month';
export type SortDirection = 'asc' | 'desc';

export interface NodePathClientOptions {
  baseUrl?: string;
  apiKey?: string;
  network?: StellarNetwork;
  timeoutMs?: number;
  retries?: number;
  fetcher?: typeof fetch;
}

export interface NetworkQueryOptions {
  network?: StellarNetwork;
}

export interface PaginationOptions {
  limit?: number;
  offset?: number;
  sort?: SortDirection;
}

export interface ActivityQueryOptions extends NetworkQueryOptions {
  days?: number;
  granularity?: Granularity;
}

export interface RetentionQueryOptions extends NetworkQueryOptions {
  granularity?: Granularity;
  periods?: number;
  days?: number;
}

export interface ProtocolListOptions extends NetworkQueryOptions, PaginationOptions {
  category?: string;
}

export interface ContractEventsOptions extends NetworkQueryOptions, PaginationOptions {
  kind?: string;
}

export interface RateLimitInfo {
  limit: number | null;
  remaining: number | null;
  resetAt: number | null;
  retryAfterSec: number | null;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface HealthResponse {
  status: string;
  service: string;
  mode: 'live' | 'demo';
}

export interface OpenApiSpecResponse {
  openapi: string;
  info: {
    title: string;
    version: string;
    description: string;
    license?: {name: string};
  };
  servers: Array<{url: string; description?: string}>;
  paths: Record<string, unknown>;
}

export interface PaginationMeta {
  limit: number;
  offset: number;
  sort: SortDirection;
}

export interface NetworkOverviewData {
  networkId: string;
  latestIndexedLedger: number | null;
  totalAccounts: number;
  totalTransactions: number;
  totalContracts: number;
  totalEvents: number;
  updatedAt: string | null;
}

export interface NetworkOverviewResponse {
  version: 1;
  mode: 'live';
  data: NetworkOverviewData;
}

export interface PeriodMetricPoint {
  bucketStart: number;
  label: string;
  activeAccounts: number;
  newAccounts: number;
  returningAccounts: number;
  txCount: number;
}

export interface WalletMetricsSummary {
  startMs: number;
  endMs: number;
  activeAccounts: number;
  newAccounts: number;
  returningAccounts: number;
  previousActiveAccounts: number | null;
  growthPct: number | null;
  txCount: number;
  txPerActiveAccount: number | null;
  series: PeriodMetricPoint[];
}

export interface NetworkActivityResponse {
  version: 1;
  mode: 'live';
  networkId: string;
  definitions: Record<string, string>;
  data: WalletMetricsSummary;
}

export interface LedgerRecord {
  sequence: number;
  hash: string;
  closedAt: string;
  txCount: number;
  operationCount: number;
}

export interface NetworkLedgersResponse {
  version: 1;
  mode: 'live';
  networkId: string;
  pagination: PaginationMeta;
  total: number;
  items: LedgerRecord[];
}

export interface AccountRecord {
  address: string;
  networkId: string;
  firstSeenLedger: number | null;
  lastSeenLedger: number | null;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  txCount: number;
}

export interface AccountSummaryResponse {
  version: 1;
  mode: 'live';
  data: AccountRecord;
}

export interface AccountTransactionRecord {
  hash: string;
  ledgerSequence: number;
  createdAt: string;
  successful: boolean;
  operationCount: number;
  feeCharged?: string | number;
}

export interface AccountActivityResponse {
  version: 1;
  mode: 'live';
  networkId: string;
  address: string;
  pagination: PaginationMeta;
  total: number;
  items: AccountTransactionRecord[];
}

export interface AccountAnalyticsResponse {
  version: 1;
  mode: 'live';
  networkId: string;
  address: string;
  data: WalletMetricsSummary;
}

export interface ContractRecord {
  contractId: string;
  networkId: string;
  firstSeenLedger: number | null;
  lastSeenLedger: number | null;
  invocationCount: number;
  uniqueCallers: number;
}

export interface ContractSummaryResponse {
  version: 1;
  mode: 'live';
  data: ContractRecord;
}

export interface ContractEventRecord {
  eventKey: string;
  contractId: string;
  txHash: string;
  ledgerSequence: number;
  occurredAt: string;
  kind: string;
  caller?: string | null;
  topics?: unknown[];
  value?: unknown;
}

export interface ContractEventsResponse {
  version: 1;
  mode: 'live';
  networkId: string;
  contractId: string;
  pagination: PaginationMeta;
  total: number;
  items: ContractEventRecord[];
}

export interface ProtocolMetricsData {
  contractId: string;
  invocations: number;
  uniqueAccounts: number;
  transactions: number;
  growthRate: number | null;
  series: Array<{
    periodStart: string;
    invocations: number;
    uniqueAccounts: number;
    transactions: number;
  }>;
}

export interface ContractAnalyticsResponse {
  version: 1;
  mode: 'live';
  networkId: string;
  definitions: Record<string, string>;
  data: ProtocolMetricsData;
}

export interface ProtocolRecord {
  id: string;
  slug: string;
  name: string;
  category: string;
  networkId: string;
  contractId: string | null;
  description?: string | null;
  website?: string | null;
}

export interface ProtocolsListResponse {
  version: 1;
  mode: 'live';
  networkId: string;
  pagination: PaginationMeta;
  total: number;
  items: ProtocolRecord[];
}

export interface ProtocolDetailResponse {
  version: 1;
  mode: 'live';
  data: ProtocolRecord;
}

export interface ProtocolAnalyticsResponse {
  version: 1;
  mode: 'live';
  networkId: string;
  protocol: ProtocolRecord;
  definitions: Record<string, string>;
  data: ProtocolMetricsData;
}

export interface RetentionCohort {
  cohortStart: string;
  cohortSize: number;
  retention: Array<number | null>;
}

export interface RetentionReportData {
  granularity: Granularity;
  periods: number;
  cohorts: RetentionCohort[];
  summary: Array<number | null>;
}

export interface RetentionReportResponse {
  version: 1;
  mode: 'live';
  networkId: string;
  definitions: Record<string, string>;
  data: RetentionReportData;
}

export interface EcosystemMetricsData {
  activeAccounts: number;
  activeContracts: number;
  totalTransactions: number;
  growthRate: number | null;
  series: Array<{
    periodStart: string;
    activeAccounts: number;
    activeContracts: number;
    transactions: number;
  }>;
}

export interface AdoptionMetricsResponse {
  version: 1;
  mode: 'live';
  networkId: string;
  definitions: Record<string, string>;
  data: EcosystemMetricsData;
}

export type StellarNetworkName = 'mainnet' | 'testnet';
export type StellarNetworkId = 'stellar:mainnet' | 'stellar:testnet';

export interface StellarNetworkConfig {
  id: StellarNetworkId;
  network: StellarNetworkName;
  name: string;
  networkPassphrase: string;
  horizonUrl: string;
  sorobanRpcUrl: string;
  feeUnit: 'stroops';
}

export interface RetryPolicy {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitterRatio?: number;
}

export interface RequestOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface TransportRequest {
  url: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface HttpTransport {
  requestJson<T>(req: TransportRequest): Promise<T>;
}

export interface PaginationOptions {
  cursor?: string;
  limit?: number;
  order?: 'asc' | 'desc';
  includeFailed?: boolean;
}

export interface HorizonLink {
  href: string;
  templated?: boolean;
}

export interface HorizonLinks {
  self?: HorizonLink;
  next?: HorizonLink;
  prev?: HorizonLink;
}

export interface HorizonPage<T> {
  records: T[];
  nextCursor: string | null;
  prevCursor: string | null;
  nextHref: string | null;
  prevHref: string | null;
}

export interface HorizonBalance {
  balance: string;
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  buying_liabilities?: string;
  selling_liabilities?: string;
}

export interface HorizonAccount {
  id: string;
  account_id: string;
  sequence: string;
  subentry_count: number;
  last_modified_ledger: number;
  last_modified_time?: string;
  balances: HorizonBalance[];
  paging_token?: string;
}

export interface HorizonTransaction {
  id: string;
  paging_token: string;
  successful: boolean;
  hash: string;
  ledger: number;
  created_at: string;
  source_account: string;
  fee_charged: string;
  max_fee: string;
  operation_count: number;
}

export interface HorizonOperation {
  id: string;
  paging_token: string;
  transaction_successful: boolean;
  source_account: string;
  type: string;
  type_i: number;
  created_at: string;
  transaction_hash: string;
  asset_type?: string;
  asset_code?: string;
  asset_issuer?: string;
  from?: string;
  to?: string;
  amount?: string;
}

export interface HorizonAsset {
  asset_type: string;
  asset_code: string;
  asset_issuer: string;
  paging_token: string;
  num_accounts?: number;
  num_claimable_balances?: number;
  num_liquidity_pools?: number;
  accounts?: {
    authorized: number;
    authorized_to_maintain_liabilities: number;
    unauthorized: number;
  };
}

export interface HorizonLedger {
  id: string;
  paging_token: string;
  hash: string;
  prev_hash?: string;
  sequence: number;
  successful_transaction_count: number;
  failed_transaction_count: number;
  operation_count: number;
  tx_set_operation_count?: number | null;
  closed_at: string;
  base_fee_in_stroops: number;
  base_reserve_in_stroops: number;
}

export interface SorobanHealth {
  status: string;
  latestLedger?: number;
  oldestLedger?: number;
  ledgerRetentionWindow?: number;
}

export interface SorobanLatestLedger {
  id: string;
  protocolVersion: number;
  sequence: number;
}

export interface SorobanEventFilter {
  type?: 'contract' | 'system' | 'diagnostic';
  contractIds?: string[];
  topics?: string[][];
}

export interface SorobanGetEventsRequest {
  startLedger?: number;
  endLedger?: number;
  filters?: SorobanEventFilter[];
  cursor?: string;
  limit?: number;
}

export interface SorobanEvent {
  type: string;
  ledger: number;
  ledgerClosedAt: string;
  contractId: string;
  id: string;
  pagingToken: string;
  inSuccessfulContractCall: boolean;
  topic: string[];
  value: string;
  txHash?: string;
}

export interface SorobanGetEventsResponse {
  events: SorobanEvent[];
  latestLedger: number;
  oldestLedger?: number;
  cursor?: string;
}

export interface SorobanGetTransactionsRequest {
  startLedger: number;
  cursor?: string;
  limit?: number;
}

export interface SorobanTransactionInfo {
  status: string;
  txHash: string;
  applicationOrder?: number;
  feeBump?: boolean;
  envelopeXdr?: string;
  resultXdr?: string;
  resultMetaXdr?: string;
  ledger: number;
  createdAt: number;
}

export interface SorobanGetTransactionsResponse {
  transactions: SorobanTransactionInfo[];
  latestLedger: number;
  latestLedgerCloseTimestamp?: number;
  oldestLedger?: number;
  cursor?: string;
}

export interface SorobanGetTransactionResponse {
  status: 'SUCCESS' | 'FAILED' | 'NOT_FOUND' | string;
  txHash?: string;
  latestLedger: number;
  latestLedgerCloseTime?: string;
  oldestLedger?: number;
  ledger?: number;
  createdAt?: string;
  envelopeXdr?: string;
  resultXdr?: string;
  resultMetaXdr?: string;
}

export interface SorobanContractDataRequest {
  contractId: string;
  keyXdr: string;
  durability?: 'temporary' | 'persistent';
}

export interface SorobanContractDataResponse {
  found: boolean;
  xdr?: string;
  lastModifiedLedgerSeq?: number;
  latestLedger: number;
}

export interface SorobanSimulateTransactionRequest {
  transactionXdr: string;
  resourceConfig?: {
    instructionLeeway?: number;
  };
}

export interface SorobanSimulateTransactionResponse {
  transactionData?: string;
  minResourceFee?: string;
  cost?: {
    cpuInsns: string;
    memBytes: string;
  };
  results?: Array<{
    auth?: string[];
    xdr?: string;
  }>;
  error?: string;
  latestLedger: number;
}

export interface HorizonClient {
  readonly network: StellarNetworkConfig;
  getAccount(accountId: string, options?: RequestOptions): Promise<HorizonAccount>;
  getAccountTransactions(
    accountId: string,
    pagination?: PaginationOptions,
    options?: RequestOptions
  ): Promise<HorizonPage<HorizonTransaction>>;
  getAccountOperations(
    accountId: string,
    pagination?: PaginationOptions,
    options?: RequestOptions
  ): Promise<HorizonPage<HorizonOperation>>;
  getAssets(
    params?: PaginationOptions & {assetCode?: string; assetIssuer?: string},
    options?: RequestOptions
  ): Promise<HorizonPage<HorizonAsset>>;
  getLedgers(pagination?: PaginationOptions, options?: RequestOptions): Promise<HorizonPage<HorizonLedger>>;
  getLedger(sequence: number, options?: RequestOptions): Promise<HorizonLedger>;
  getTransaction(hash: string, options?: RequestOptions): Promise<HorizonTransaction>;
  getTransactionOperations(
    hash: string,
    pagination?: PaginationOptions,
    options?: RequestOptions
  ): Promise<HorizonPage<HorizonOperation>>;
  paginate<T>(
    fetchPage: (cursor?: string) => Promise<HorizonPage<T>>,
    options?: {maxPages?: number; startCursor?: string}
  ): AsyncGenerator<HorizonPage<T>, void, void>;
}

export interface SorobanClient {
  readonly network: StellarNetworkConfig;
  getHealth(options?: RequestOptions): Promise<SorobanHealth>;
  getLatestLedger(options?: RequestOptions): Promise<SorobanLatestLedger>;
  getContractData(
    request: SorobanContractDataRequest,
    options?: RequestOptions
  ): Promise<SorobanContractDataResponse>;
  getEvents(request: SorobanGetEventsRequest, options?: RequestOptions): Promise<SorobanGetEventsResponse>;
  getTransactions(
    request: SorobanGetTransactionsRequest,
    options?: RequestOptions
  ): Promise<SorobanGetTransactionsResponse>;
  getTransaction(hash: string, options?: RequestOptions): Promise<SorobanGetTransactionResponse>;
  simulateTransaction(
    request: SorobanSimulateTransactionRequest,
    options?: RequestOptions
  ): Promise<SorobanSimulateTransactionResponse>;
}

export interface StellarClientOptions {
  network?: string;
  horizonUrl?: string;
  sorobanRpcUrl?: string;
  timeoutMs?: number;
  retry?: Partial<RetryPolicy>;
  fetcher?: typeof globalThis.fetch;
  sleep?: (ms: number) => Promise<void>;
}

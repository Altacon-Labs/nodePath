export interface StellarNetworkDefinition {
  readonly id: 'stellar:mainnet' | 'stellar:testnet';
  readonly family: 'stellar';
  readonly chainId: 'stellar';
  readonly network: 'mainnet' | 'testnet';
  readonly name: string;
  readonly symbol: 'XLM';
  readonly networkPassphrase: string;
  readonly defaultHorizonUrl: string;
  readonly defaultSorobanRpcUrl: string;
  readonly feeUnit: 'stroops';
}

export interface EvmChainDefinition {
  readonly id: string;
  readonly family: 'evm';
  readonly chainId: string;
  readonly network: 'mainnet';
  readonly name: string;
  readonly symbol: string;
}

export type NetworkDefinition = StellarNetworkDefinition | EvmChainDefinition;

export const STELLAR_NETWORKS: {
  readonly mainnet: StellarNetworkDefinition;
  readonly testnet: StellarNetworkDefinition;
}

export const EVM_CHAINS: Record<string, EvmChainDefinition>;
export const CHAIN_REGISTRY: Record<string, NetworkDefinition>;
export const STELLAR_STRKEY_RE: RegExp;
export const STELLAR_CONTRACT_RE: RegExp;
export const STELLAR_ACCOUNT_RE: RegExp;

export function isStellarNetwork(input: unknown): boolean;
export function normalizeNetwork(input?: string | number): NetworkDefinition;
export function normalizeStellarAddress(
  address: string,
  options?: {allowAccount?: boolean; allowContract?: boolean}
): string;
export function normalizeWallet(address: string, networkOrChainId?: string | number): string;
export function normalizeContract(
  contractId: string,
  networkOrChainId?: string | number,
  options?: {allowStellarAccount?: boolean}
): string;
export function normalizeTxHash(hash: string, networkOrChainId?: string | number): string;
export function transactionKey(input: {
  chainId: string | number;
  network?: string;
  transactionHash: string;
  logIndex?: number;
  operationIndex?: number;
}): string;
export function createNormalizedEvent(input: {
  chainId?: string | number;
  network?: string;
  ledger: number;
  transactionHash: string;
  eventIndex?: number;
  contractId?: string | null;
  wallet: string;
  kind?: string;
  timestamp: number;
}): {
  readonly id: string;
  readonly chainId: string;
  readonly network: string;
  readonly networkId: string;
  readonly ledger: number;
  readonly transactionHash: string;
  readonly eventIndex: number;
  readonly contractId: string | null;
  readonly wallet: string;
  readonly kind: string;
  readonly timestamp: number;
};
export function retentionRate(
  cohortWallets: string[],
  returningWallets: string[],
  networkOrChainId?: string | number
): number;

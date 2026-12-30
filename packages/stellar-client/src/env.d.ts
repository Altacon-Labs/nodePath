declare module '@nodepath/domain' {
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

  export const STELLAR_NETWORKS: {
    readonly mainnet: StellarNetworkDefinition;
    readonly testnet: StellarNetworkDefinition;
  };

  export function normalizeNetwork(input?: string | number): {
    readonly id: 'stellar:mainnet' | 'stellar:testnet';
    readonly family: string;
    readonly chainId: string;
    readonly network: string;
    readonly name: string;
    readonly symbol: string;
    readonly networkPassphrase?: string;
    readonly defaultHorizonUrl?: string;
    readonly defaultSorobanRpcUrl?: string;
    readonly feeUnit?: string;
  };

  export function normalizeStellarAddress(
    address: string,
    options?: {allowAccount?: boolean; allowContract?: boolean}
  ): string;

  export function normalizeContract(
    contractId: string,
    networkOrChainId?: string | number,
    options?: {allowStellarAccount?: boolean}
  ): string;

  export function normalizeTxHash(hash: string, networkOrChainId?: string | number): string;
}

declare module 'node:test' {
  export default function test(name: string, fn: () => void | Promise<void>): void;
}

declare module 'node:assert/strict' {
  const assert: {
    equal(actual: unknown, expected: unknown, message?: string): void;
    notEqual(actual: unknown, expected: unknown, message?: string): void;
    deepEqual(actual: unknown, expected: unknown, message?: string): void;
    ok(value: unknown, message?: string): void;
    throws(fn: () => unknown, error?: unknown, message?: string): void;
    rejects(fn: () => Promise<unknown>, error?: unknown, message?: string): Promise<void>;
  };
  export default assert;
}

declare const process: {
  env: Record<string, string | undefined>;
};

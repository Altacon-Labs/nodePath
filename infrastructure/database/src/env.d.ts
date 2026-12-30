declare module '@nodepath/domain' {
  export function normalizeNetwork(input?: string | number): {
    readonly id: string;
    readonly family: string;
    readonly chainId: string;
    readonly network: string;
  };
  export function normalizeWallet(address: string, networkOrChainId?: string | number): string;
  export function normalizeContract(
    contractId: string,
    networkOrChainId?: string | number,
    options?: {allowStellarAccount?: boolean}
  ): string;
  export function normalizeTxHash(hash: string, networkOrChainId?: string | number): string;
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
}

declare module 'pg' {
  export class Pool {
    constructor(config: Record<string, unknown>);
    query(text: string, values?: readonly unknown[]): Promise<{rows: unknown[]; rowCount: number | null}>;
    connect(): Promise<{
      query(text: string, values?: readonly unknown[]): Promise<{rows: unknown[]; rowCount: number | null}>;
      release(): void;
    }>;
    end(): Promise<void>;
  }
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

declare module 'node:crypto' {
  export function createHash(algorithm: string): {
    update(data: string): {digest(encoding: 'hex'): string};
  };
}

declare module 'node:fs/promises' {
  export function readdir(path: string | URL): Promise<string[]>;
  export function readFile(path: string | URL, encoding: 'utf8'): Promise<string>;
}

declare const process: {
  env: Record<string, string | undefined>;
};

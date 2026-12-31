declare module '@nodepath/mock-data' {
  export function sampleProject(now?: number): {
    id: string;
    name: string;
    chainId: string;
    contract: string;
    source: string;
    events: Array<{wallet: string; hash: string; timestamp: number}>;
  };
  export function sampleExploreData(now?: number): {
    chains: Record<string, unknown>;
    defaultChainId: string;
    updatedAt: string;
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

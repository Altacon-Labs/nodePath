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
  on(event: string, listener: () => void): void;
};

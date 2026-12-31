import type {RateLimitInfo} from '../types/index.ts';

export class NodePathError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'NodePathError';
    this.code = code;
  }
}

export class NodePathApiError extends NodePathError {
  readonly status: number;
  readonly details?: unknown;
  readonly rateLimit?: RateLimitInfo;

  constructor(
    status: number,
    code: string,
    message: string,
    options: {details?: unknown; rateLimit?: RateLimitInfo} = {}
  ) {
    super(code, message);
    this.name = 'NodePathApiError';
    this.status = status;
    this.details = options.details;
    this.rateLimit = options.rateLimit;
  }
}

export class NodePathNetworkError extends NodePathError {
  readonly causeError?: unknown;

  constructor(message: string, causeError?: unknown) {
    super('NETWORK_ERROR', message);
    this.name = 'NodePathNetworkError';
    this.causeError = causeError;
  }
}

export class NodePathTimeoutError extends NodePathError {
  readonly timeoutMs: number;

  constructor(timeoutMs: number) {
    super('TIMEOUT_ERROR', `NodePath API request timed out after ${timeoutMs}ms`);
    this.name = 'NodePathTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

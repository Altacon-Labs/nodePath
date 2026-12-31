import type {HttpTransport} from '../client/http.ts';
import type {
  AccountActivityResponse,
  AccountAnalyticsResponse,
  AccountSummaryResponse,
  NetworkQueryOptions,
  PaginationOptions
} from '../types/index.ts';

export class AccountsResource {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  get(address: string, options: NetworkQueryOptions = {}): Promise<AccountSummaryResponse> {
    return this.http.get(`/api/v1/accounts/${encodeURIComponent(address)}`, {
      network: options.network ?? this.http.defaultNetwork
    });
  }

  activity(
    address: string,
    options: NetworkQueryOptions & PaginationOptions = {}
  ): Promise<AccountActivityResponse> {
    return this.http.get(`/api/v1/accounts/${encodeURIComponent(address)}/activity`, {
      network: options.network ?? this.http.defaultNetwork,
      limit: options.limit,
      offset: options.offset,
      sort: options.sort
    });
  }

  analytics(
    address: string,
    options: NetworkQueryOptions & {days?: number} = {}
  ): Promise<AccountAnalyticsResponse> {
    return this.http.get(`/api/v1/accounts/${encodeURIComponent(address)}/analytics`, {
      network: options.network ?? this.http.defaultNetwork,
      days: options.days
    });
  }
}

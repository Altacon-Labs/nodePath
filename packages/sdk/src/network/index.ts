import type {HttpTransport} from '../client/http.ts';
import type {
  ActivityQueryOptions,
  NetworkActivityResponse,
  NetworkLedgersResponse,
  NetworkOverviewResponse,
  NetworkQueryOptions,
  PaginationOptions
} from '../types/index.ts';

export class NetworkResource {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  overview(options: NetworkQueryOptions = {}): Promise<NetworkOverviewResponse> {
    return this.http.get('/api/v1/network/overview', {
      network: options.network ?? this.http.defaultNetwork
    });
  }

  activity(options: ActivityQueryOptions = {}): Promise<NetworkActivityResponse> {
    return this.http.get('/api/v1/network/activity', {
      network: options.network ?? this.http.defaultNetwork,
      days: options.days,
      granularity: options.granularity
    });
  }

  ledgers(options: NetworkQueryOptions & PaginationOptions = {}): Promise<NetworkLedgersResponse> {
    return this.http.get('/api/v1/network/ledgers', {
      network: options.network ?? this.http.defaultNetwork,
      limit: options.limit,
      offset: options.offset,
      sort: options.sort
    });
  }
}

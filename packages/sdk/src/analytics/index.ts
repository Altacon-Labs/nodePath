import type {HttpTransport} from '../client/http.ts';
import type {
  ActivityQueryOptions,
  AdoptionMetricsResponse,
  RetentionQueryOptions,
  RetentionReportResponse
} from '../types/index.ts';

export class AnalyticsResource {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  retention(options: RetentionQueryOptions = {}): Promise<RetentionReportResponse> {
    return this.http.get('/api/v1/analytics/retention', {
      network: options.network ?? this.http.defaultNetwork,
      granularity: options.granularity,
      periods: options.periods,
      days: options.days
    });
  }

  adoption(options: ActivityQueryOptions = {}): Promise<AdoptionMetricsResponse> {
    return this.http.get('/api/v1/analytics/adoption', {
      network: options.network ?? this.http.defaultNetwork,
      days: options.days,
      granularity: options.granularity
    });
  }
}

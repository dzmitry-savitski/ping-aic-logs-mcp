import { appConfig } from './config.js';
import type { AmLogSource, LogsResponse, LogEntry, RateLimitInfo } from './types.js';

export interface SearchLogsParams {
  source: AmLogSource;
  beginTime: string;
  endTime?: string;
  filter?: string;
  transactionId?: string;
  pagedResultsCookie?: string;
}

export interface SearchLogsResult {
  logs: LogEntry[];
  pagedResultsCookie?: string;
  rateLimit: RateLimitInfo;
}

export class PingAicApiError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public retryAfter?: number
  ) {
    super(message);
    this.name = 'PingAicApiError';
  }
}

export class PingAicClient {
  private baseUrl: string;
  private apiKey: string;
  private apiSecret: string;

  constructor() {
    this.baseUrl = appConfig.PING_AIC_TENANT_URL.replace(/\/$/, '');
    this.apiKey = appConfig.PING_AIC_API_KEY;
    this.apiSecret = appConfig.PING_AIC_API_SECRET;
  }

  private buildUrl(endpoint: string, params: Record<string, string>): string {
    const url = new URL(`${this.baseUrl}${endpoint}`);
    for (const [key, value] of Object.entries(params)) {
      if (value) {
        url.searchParams.append(key, value);
      }
    }
    return url.toString();
  }

  private parseRateLimitHeaders(headers: Headers): RateLimitInfo {
    return {
      limit: parseInt(headers.get('X-RateLimit-Limit') || '60', 10),
      remaining: parseInt(headers.get('X-RateLimit-Remaining') || '60', 10),
      reset: parseInt(headers.get('X-RateLimit-Reset') || '0', 10),
    };
  }

  async searchLogs(params: SearchLogsParams): Promise<SearchLogsResult> {
    const queryParams: Record<string, string> = {
      source: params.source,
      beginTime: params.beginTime,
    };

    if (params.endTime) {
      queryParams.endTime = params.endTime;
    }

    if (params.transactionId) {
      queryParams.transactionId = params.transactionId;
    }

    if (params.filter) {
      queryParams._queryFilter = params.filter;
    }

    if (params.pagedResultsCookie) {
      queryParams._pagedResultsCookie = params.pagedResultsCookie;
    }

    const url = this.buildUrl('/monitoring/logs', queryParams);

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'x-api-key': this.apiKey,
        'x-api-secret': this.apiSecret,
        'Accept': 'application/json',
      },
    });

    const rateLimit = this.parseRateLimitHeaders(response.headers);

    if (!response.ok) {
      if (response.status === 401) {
        throw new PingAicApiError(
          'Invalid API credentials. Check .env file for PING_AIC_API_KEY and PING_AIC_API_SECRET',
          401
        );
      }

      if (response.status === 429) {
        const retryAfter = parseInt(response.headers.get('Retry-After') || '60', 10);
        throw new PingAicApiError(
          `Rate limit exceeded. Try again in ${retryAfter} seconds.`,
          429,
          retryAfter
        );
      }

      let errorMessage = `API request failed with status ${response.status}`;
      try {
        const errorBody = await response.text();
        if (errorBody) {
          errorMessage += `: ${errorBody}`;
        }
      } catch {
        // Ignore error reading body
      }

      throw new PingAicApiError(errorMessage, response.status);
    }

    const data = (await response.json()) as LogsResponse;

    return {
      logs: data.result,
      pagedResultsCookie: data.pagedResultsCookie,
      rateLimit,
    };
  }

  /**
   * Search logs across a time range that may span multiple days.
   * Automatically splits into 24-hour chunks and aggregates results.
   */
  async searchLogsMultiDay(params: {
    source: AmLogSource;
    beginTime: Date;
    endTime: Date;
    filter?: string;
    transactionId?: string;
    maxResults?: number;
  }): Promise<{ logs: LogEntry[]; rateLimit: RateLimitInfo }> {
    const { source, beginTime, endTime, filter, transactionId, maxResults = 1000 } = params;
    const allLogs: LogEntry[] = [];
    let lastRateLimit: RateLimitInfo = { limit: 60, remaining: 60, reset: 0 };

    // Split time range into 24-hour chunks
    const MS_PER_DAY = 24 * 60 * 60 * 1000;
    let chunkStart = new Date(beginTime);

    while (chunkStart < endTime && allLogs.length < maxResults) {
      const chunkEnd = new Date(Math.min(chunkStart.getTime() + MS_PER_DAY, endTime.getTime()));

      let pagedResultsCookie: string | undefined;

      // Fetch all pages for this chunk
      do {
        const result = await this.searchLogs({
          source,
          beginTime: chunkStart.toISOString(),
          endTime: chunkEnd.toISOString(),
          filter,
          transactionId,
          pagedResultsCookie,
        });

        allLogs.push(...result.logs);
        lastRateLimit = result.rateLimit;
        pagedResultsCookie = result.pagedResultsCookie;

        // Check if we've hit the max results
        if (allLogs.length >= maxResults) {
          break;
        }

        // Check rate limit - if we're running low, stop early
        if (result.rateLimit.remaining < 5) {
          console.error(`Warning: Rate limit low (${result.rateLimit.remaining} remaining)`);
        }
      } while (pagedResultsCookie && allLogs.length < maxResults);

      chunkStart = chunkEnd;
    }

    // Trim to maxResults if needed
    const trimmedLogs = allLogs.slice(0, maxResults);

    return {
      logs: trimmedLogs,
      rateLimit: lastRateLimit,
    };
  }
}

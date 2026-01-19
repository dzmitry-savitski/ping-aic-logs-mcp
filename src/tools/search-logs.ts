import { z } from 'zod';
import { PingAicClient, PingAicApiError } from '../ping-aic-client.js';
import { AM_LOG_SOURCES, type AmLogSource } from '../types.js';

export const searchLogsSchema = z.object({
  source: z.enum(AM_LOG_SOURCES as unknown as [string, ...string[]]).describe(
    'Log source to search'
  ),
  beginTime: z.string().describe(
    'Start time in ISO8601 format (e.g., 2024-01-10T00:00:00Z). Required.'
  ),
  endTime: z.string().optional().describe(
    'End time in ISO8601 format. Defaults to now. Max 24h after beginTime per API call, but this tool handles multi-day ranges automatically.'
  ),
  filter: z.string().optional().describe(
    `Query filter expression using SCIM-like syntax. Format: /path/to/field OPERATOR "value". ` +
    `Operators: eq (equals), co (contains), sw (starts with). ` +
    `Examples: /payload/level eq "ERROR", /payload co "authentication failed", ` +
    `/payload/result eq "FAILED", /payload/client/ip co "10.104.1", ` +
    `/payload/entries/info/nodeType eq "UsernameCollectorNode"`
  ),
  transactionId: z.string().optional().describe(
    'Filter by transaction ID'
  ),
  maxResults: z.number().min(1).max(1000).optional().default(100).describe(
    'Maximum results to return (default: 100, max: 1000)'
  ),
});

export type SearchLogsInput = z.infer<typeof searchLogsSchema>;

export async function searchLogs(input: SearchLogsInput): Promise<string> {
  const client = new PingAicClient();

  // Parse and validate times
  const beginTime = new Date(input.beginTime);
  if (isNaN(beginTime.getTime())) {
    return JSON.stringify({
      error: `Invalid beginTime: ${input.beginTime}. Use ISO8601 format (e.g., 2024-01-10T00:00:00Z)`,
    });
  }

  const endTime = input.endTime ? new Date(input.endTime) : new Date();
  if (isNaN(endTime.getTime())) {
    return JSON.stringify({
      error: `Invalid endTime: ${input.endTime}. Use ISO8601 format (e.g., 2024-01-10T00:00:00Z)`,
    });
  }

  // Validate time range
  if (beginTime >= endTime) {
    return JSON.stringify({
      error: 'beginTime must be before endTime',
    });
  }

  // Check 30-day retention limit
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  if (beginTime < thirtyDaysAgo) {
    return JSON.stringify({
      error: 'beginTime cannot be more than 30 days ago (Ping AIC retention limit)',
    });
  }

  try {
    const result = await client.searchLogsMultiDay({
      source: input.source as AmLogSource,
      beginTime,
      endTime,
      filter: input.filter,
      transactionId: input.transactionId,
      maxResults: input.maxResults,
    });

    // Format logs for readability
    const formattedLogs = result.logs.map((log) => ({
      timestamp: log.timestamp,
      source: log.source,
      payload: typeof log.payload === 'string'
        ? tryParseJson(log.payload)
        : log.payload,
    }));

    return JSON.stringify({
      count: formattedLogs.length,
      timeRange: {
        begin: beginTime.toISOString(),
        end: endTime.toISOString(),
      },
      rateLimit: {
        remaining: result.rateLimit.remaining,
        limit: result.rateLimit.limit,
      },
      logs: formattedLogs,
    }, null, 2);
  } catch (error) {
    if (error instanceof PingAicApiError) {
      return JSON.stringify({
        error: error.message,
        statusCode: error.statusCode,
        retryAfter: error.retryAfter,
      });
    }

    return JSON.stringify({
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    });
  }
}

function tryParseJson(str: string): unknown {
  try {
    return JSON.parse(str);
  } catch {
    return str;
  }
}

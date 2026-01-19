// AM Log Sources
export const AM_LOG_SOURCES = [
  'am-authentication',
  'am-access',
  'am-activity',
  'am-core',
  'am-everything',
] as const;

export type AmLogSource = (typeof AM_LOG_SOURCES)[number];

// Log source descriptions for the get_log_sources tool
export const LOG_SOURCE_DESCRIPTIONS: Record<AmLogSource, {
  type: string;
  description: string;
  commonPayloadFields: string[];
  filterExamples: string[];
}> = {
  'am-authentication': {
    type: 'Audit',
    description: 'Login attempts, journey completions, authentication failures. Records AM-LOGIN-COMPLETED, AM-TREE-LOGIN-STARTED/COMPLETED, AM-LOGOUT events.',
    commonPayloadFields: [
      '/payload/result - Authentication result: "SUCCESSFUL" or "FAILED"',
      '/payload/principal - User identifier (array)',
      '/payload/eventName - Event type: "AM-LOGIN-COMPLETED", "AM-LOGOUT", etc.',
      '/payload/entries/info/nodeType - Authentication node type in journey',
      '/payload/entries/info/treeName - Authentication journey/tree name',
      '/payload/entries/info/authLevel - Authentication level achieved',
    ],
    filterExamples: [
      '/payload/result eq "FAILED" - Find failed authentications',
      '/payload/eventName eq "AM-LOGIN-COMPLETED" - Find completed logins',
      '/payload/entries/info/treeName co "Login" - Find specific journey',
    ],
  },
  'am-access': {
    type: 'Audit',
    description: 'Incoming AM access calls with HTTP method, path, request/response details, and transaction IDs.',
    commonPayloadFields: [
      '/payload/http/request/method - HTTP method (GET, POST, etc.)',
      '/payload/http/request/path - Request path',
      '/payload/http/response/status - HTTP status code',
      '/payload/client/ip - Client IP address',
      '/payload/eventName - "AM-ACCESS-ATTEMPT" or "AM-ACCESS-OUTCOME"',
    ],
    filterExamples: [
      '/payload/http/response/status eq "401" - Find unauthorized requests',
      '/payload/client/ip co "10.104.1" - Filter by client IP subnet',
      '/payload/http/request/path co "/oauth2" - Find OAuth2 requests',
    ],
  },
  'am-activity': {
    type: 'Audit',
    description: 'State changes to objects - sessions created/destroyed, identity changes, group changes.',
    commonPayloadFields: [
      '/payload/eventName - Event type: "AM-SESSION-CREATED", "AM-SESSION-DESTROYED", etc.',
      '/payload/operation - Operation type: "CREATE", "UPDATE", "DELETE"',
      '/payload/objectId - Object identifier',
    ],
    filterExamples: [
      '/payload/eventName eq "AM-SESSION-CREATED" - Find new sessions',
      '/payload/eventName eq "AM-SESSION-DESTROYED" - Find ended sessions',
    ],
  },
  'am-core': {
    type: 'Debug',
    description: 'Debug logging for AM. WARNING level and above in staging/production, DEBUG level in development.',
    commonPayloadFields: [
      '/payload/level - Log level: "DEBUG", "INFO", "WARNING", "ERROR"',
      '/payload/logger - Logger name/class',
      '/payload/message - Log message',
    ],
    filterExamples: [
      '/payload/level eq "ERROR" - Find errors',
      '/payload/level eq "WARNING" - Find warnings',
      '/payload co "exception" - Search for exceptions in message',
    ],
  },
  'am-everything': {
    type: 'Combined',
    description: 'Aggregates all AM sources: authentication, access, activity, config, and core logs.',
    commonPayloadFields: [
      'All fields from other sources are available',
      '/payload/eventName - Useful to distinguish event types',
    ],
    filterExamples: [
      '/payload co "error" - Search across all logs for "error"',
      '/payload/eventName sw "AM-" - Filter by AM event prefix',
    ],
  },
};

// Query filter syntax reference
export const FILTER_SYNTAX_REFERENCE = {
  description: 'SCIM-like filter syntax for querying logs',
  format: '/path/to/field OPERATOR "value"',
  operators: {
    'eq': 'Equals - exact match',
    'co': 'Contains - substring match',
    'sw': 'Starts with - prefix match',
  },
  notes: [
    'Field paths start with /payload for log content',
    'Use /payload co "text" to search entire payload as string',
    'Array fields: do not include array index (e.g., /payload/principal not /payload/principal/0)',
    'String values must be quoted with double quotes',
  ],
};

// Ping AIC API response types
export interface LogEntry {
  payload: string | Record<string, unknown>;
  timestamp: string;
  type: string;
  source: string;
}

export interface LogsResponse {
  result: LogEntry[];
  resultCount: string;
  pagedResultsCookie?: string;
  totalPagedResultsPolicy: string;
  totalPagedResults: number;
  remainingPagedResults: number;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: number;
}

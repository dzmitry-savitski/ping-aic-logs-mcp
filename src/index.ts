#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

import { searchLogs, searchLogsSchema } from './tools/search-logs.js';
import { getLogSources } from './tools/get-log-sources.js';
import { getCurrentTime } from './tools/get-current-time.js';

// Validate config at startup (will throw if invalid)
import './config.js';

const server = new Server(
  {
    name: 'ping-aic-logs',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'search_logs',
        description:
          'Search Ping AIC AM logs with filtering and pagination. Supports searching back up to 30 days. For queries spanning multiple days, automatically makes multiple API calls and aggregates results.',
        inputSchema: {
          type: 'object',
          properties: {
            source: {
              type: 'string',
              enum: ['am-authentication', 'am-access', 'am-activity', 'am-core', 'am-everything'],
              description: 'Log source to search',
            },
            beginTime: {
              type: 'string',
              description: 'Start time in ISO8601 format (e.g., 2024-01-10T00:00:00Z). Required.',
            },
            endTime: {
              type: 'string',
              description: 'End time in ISO8601 format. Defaults to now.',
            },
            filter: {
              type: 'string',
              description: 'Query filter expression using SCIM-like syntax. Format: /path/to/field OPERATOR "value". Operators: eq (equals), co (contains), sw (starts with). Examples: /payload/level eq "ERROR", /payload co "authentication failed", /payload/result eq "FAILED", /payload/client/ip co "10.104.1", /payload/entries/info/nodeType eq "UsernameCollectorNode"',
            },
            transactionId: {
              type: 'string',
              description: 'Filter by transaction ID',
            },
            maxResults: {
              type: 'number',
              description: 'Maximum results to return (default: 100, max: 1000)',
              default: 100,
            },
          },
          required: ['source', 'beginTime'],
        },
      },
      {
        name: 'get_log_sources',
        description: 'List available Ping AIC AM log sources and their descriptions.',
        inputSchema: {
          type: 'object',
          properties: {},
          required: [],
        },
      },
      {
        name: 'get_current_time',
        description: 'Get current date/time in ISO8601 format for use with search_logs.',
        inputSchema: {
          type: 'object',
          properties: {},
          required: [],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    case 'search_logs': {
      const parsed = searchLogsSchema.safeParse(args);
      if (!parsed.success) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: 'Invalid arguments',
                details: parsed.error.issues,
              }),
            },
          ],
        };
      }
      const result = await searchLogs(parsed.data);
      return {
        content: [{ type: 'text', text: result }],
      };
    }

    case 'get_log_sources': {
      const result = await getLogSources();
      return {
        content: [{ type: 'text', text: result }],
      };
    }

    case 'get_current_time': {
      const result = await getCurrentTime();
      return {
        content: [{ type: 'text', text: result }],
      };
    }

    default:
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: `Unknown tool: ${name}` }),
          },
        ],
      };
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Ping AIC Logs MCP server started');
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

# ping-aic-logs-mcp

MCP server for querying Ping AIC (Access Management) logs.

## Setup

1. Install dependencies and build:
   ```bash
   npm install
   npm run build
   ```

2. Create `.env` file with your Ping AIC credentials:
   ```
   PING_AIC_TENANT_URL=https://<tenant>.forgeblocks.com
   PING_AIC_API_KEY=<api-key>
   PING_AIC_API_SECRET=<api-secret>
   ```

3. Configure your MCP client to run `node /path/to/ping-aic-logs-mcp/dist/index.js`

## Tools

- **search_logs** - Query AM logs with time range and filters (supports multi-day queries)
- **get_log_sources** - List available log sources and filter syntax

## Supported Log Sources

`am-authentication`, `am-access`, `am-activity`, `am-core`, `am-everything`

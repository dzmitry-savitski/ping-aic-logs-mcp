# Ping AIC Logs MCP Server - Specification

## Overview
MCP server for retrieving Ping AIC (Access Management) logs for day-to-day troubleshooting.

**Key Decisions:**
- **Language**: TypeScript/Node.js (official MCP SDK)
- **Transport**: Local stdio only (no network exposure)
- **Credentials**: Environment variables (loaded from `.env` file)
- **Log Sources**: All AM sources

---

## Architecture

```
┌──────────────────────────────────────────────────────┐
│ User's Machine                                       │
│  ┌─────────────┐      stdio      ┌───────────────┐  │
│  │ MCP Client  │◄───────────────►│ MCP Server    │  │
│  │ (Claude)    │                 │ (Node.js)     │  │
│  └─────────────┘                 └───────┬───────┘  │
│                                          │          │
│                           Reads .env at startup     │
│                                  ┌───────▼───────┐  │
│                                  │ .env file     │  │
│                                  │ (in project)  │  │
│                                  └───────────────┘  │
└──────────────────────────────────────────────────────┘
                         │
                         │ HTTPS (x-api-key, x-api-secret)
                         ▼
              ┌──────────────────────┐
              │ Ping AIC Tenant      │
              │ /monitoring/logs     │
              └──────────────────────┘
```

---

## Configuration

### Environment Variables (`.env` file in project directory)
```bash
# Required
PING_AIC_TENANT_URL=https://<tenant>.forgeblocks.com
PING_AIC_API_KEY=<api-key>
PING_AIC_API_SECRET=<api-secret>
```

The MCP server loads credentials from the `.env` file in the project directory at startup. This keeps secrets out of the Claude Desktop config.

### Claude Desktop Configuration
```json
{
  "mcpServers": {
    "ping-aic-logs": {
      "command": "node",
      "args": ["/path/to/ping-aic-logs-mcp/dist/index.js"]
    }
  }
}
```

**Note:** No credentials in the MCP config. The server reads them from the `.env` file in its working directory.

---

## Ping AIC API Reference

### Endpoint
| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/monitoring/logs` | GET | Query logs with time range and filters |

### AM Log Sources
| Source | Type | Use Case |
|--------|------|----------|
| `am-authentication` | Audit | Login attempts, journey completions, auth failures |
| `am-access` | Audit | API calls, HTTP requests/responses |
| `am-activity` | Audit | Session events, identity changes |
| `am-core` | Debug | Debug-level logs (WARNING+ in prod) |
| `am-everything` | Combined | All AM logs aggregated |

### API Constraints
- 60 requests/minute per environment
- 1,000 logs per response (paginated via `pagedResultsCookie`)
- **30-day retention** - logs older than 30 days are not available
- **Max 24-hour query window per request** - for longer ranges, multiple queries needed

### Query Filter Syntax

The API uses SCIM-like filter syntax:

**Format:** `/path/to/field OPERATOR "value"`

**Operators:**
| Operator | Meaning | Example |
|----------|---------|---------|
| `eq` | Equals (exact match) | `/payload/level eq "ERROR"` |
| `co` | Contains (substring) | `/payload co "authentication failed"` |
| `sw` | Starts with (prefix) | `/payload/eventName sw "AM-"` |

**Common payload fields by source:**

| Source | Field | Description |
|--------|-------|-------------|
| am-authentication | `/payload/result` | `"SUCCESSFUL"` or `"FAILED"` |
| am-authentication | `/payload/eventName` | `"AM-LOGIN-COMPLETED"`, `"AM-LOGOUT"`, etc. |
| am-authentication | `/payload/entries/info/treeName` | Authentication journey name |
| am-access | `/payload/http/response/status` | HTTP status code |
| am-access | `/payload/client/ip` | Client IP address |
| am-access | `/payload/http/request/path` | Request path |
| am-core | `/payload/level` | `"DEBUG"`, `"INFO"`, `"WARNING"`, `"ERROR"` |
| am-activity | `/payload/eventName` | `"AM-SESSION-CREATED"`, `"AM-SESSION-DESTROYED"` |

**Notes:**
- Use `/payload co "text"` to search entire payload as string
- Array fields: don't include array index (use `/payload/principal` not `/payload/principal/0`)
- String values must be in double quotes

---

## MCP Tools

### 1. `search_logs`
Query logs with filtering and pagination. Supports searching back up to 30 days.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| `source` | enum | Yes | `am-authentication`, `am-access`, `am-activity`, `am-core`, `am-everything` |
| `beginTime` | string | Yes | ISO8601 datetime (e.g., `2024-01-10T00:00:00Z`) |
| `endTime` | string | No | ISO8601 datetime (default: now). Max 24h after beginTime per API call. |
| `filter` | string | No | Query filter using SCIM-like syntax (see above) |
| `transactionId` | string | No | Filter by transaction ID |
| `maxResults` | number | No | Max results to return (default: 100, max: 1000) |

**Time Range Handling:**
- API allows max 24-hour window per request
- For queries spanning multiple days, the tool will automatically make multiple API calls and aggregate results
- Example: 10-day search = up to 10 API calls (one per day)

**Example queries:**
- "Search am-authentication for failed logins": `source=am-authentication, filter=/payload/result eq "FAILED"`
- "Find errors in am-core": `source=am-core, filter=/payload/level eq "ERROR"`
- "Search by transaction ID": `source=am-everything, transactionId=abc-123-def`
- "Find OAuth2 requests": `source=am-access, filter=/payload/http/request/path co "/oauth2"`

### 2. `get_log_sources`
List available log sources and their descriptions (informational).

**Parameters:** None

**Returns:** List of available AM log sources with descriptions.

### 3. `get_current_time`
Get current date/time in ISO8601 format for use with `search_logs`.

**Parameters:** None

**Returns:** Current time in ISO8601 format and Unix timestamp.

---

## Security Measures

### Credential Protection
1. **Credentials in `.env` only** - never in MCP config or code
2. **Never expose credentials in tool responses** - API key/secret never returned to MCP client
3. **Validate at startup** - Fail fast with clear error if credentials missing
4. **Mask in errors** - Replace credentials with `***` in any error messages
5. **`.env` in `.gitignore`** - prevent accidental commits

### Input Validation
1. **Sanitize filter expressions** - Validate query filter syntax before sending to API
2. **Validate time ranges** - Ensure beginTime is within 30-day retention window
3. **Rate limit awareness** - Track request count, warn when approaching limits

### Error Handling
1. **401 Unauthorized** - Clear message: "Invalid API credentials. Check .env file for PING_AIC_API_KEY and PING_AIC_API_SECRET"
2. **429 Too Many Requests** - Return retry-after time, suggest reducing query frequency
3. **Network errors** - Distinguish between tenant unreachable vs API errors

---

## Project Structure

```
ping-aic-logs-mcp/
├── src/
│   ├── index.ts              # MCP server entry point
│   ├── config.ts             # Environment variable loading & validation
│   ├── ping-aic-client.ts    # Ping AIC API client
│   ├── tools/
│   │   ├── search-logs.ts    # Main search tool with multi-day support
│   │   ├── get-log-sources.ts
│   │   └── get-current-time.ts
│   └── types.ts              # TypeScript interfaces
├── package.json
├── tsconfig.json
├── .env.example              # Template for credentials (committed)
├── .env                      # Actual credentials (NOT committed)
├── .gitignore                # Ensures .env is ignored
└── README.md
```

---

## Implementation Plan

### Phase 1: Core Infrastructure
1. Initialize Node.js project with TypeScript
2. Install dependencies: `@modelcontextprotocol/sdk`, `dotenv`, `zod` (validation)
3. Create `.env.example` template and `.gitignore`
4. Implement config loading with validation (reads from `.env`)
5. Implement Ping AIC API client with error handling

### Phase 2: MCP Server & Tools
1. Create MCP server with stdio transport
2. Implement `search_logs` tool with multi-day query support
3. Implement `get_log_sources` tool

### Phase 3: Testing & Documentation
1. Manual testing with Claude Desktop
2. Write README with setup instructions

---

## Verification Steps

After implementation, verify by:

1. **Configuration test**: Start MCP server without `.env` - should fail with clear error
2. **Connection test**: Use `get_log_sources` tool to verify API connectivity
3. **Search test**: Query `am-authentication` logs for a specific date range
4. **Multi-day test**: Query logs spanning 3+ days, verify aggregation works
5. **Transaction ID test**: Search by specific transaction ID
6. **Error handling**: Test with invalid credentials, verify error message is helpful

---

## Dependencies

```json
{
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "dotenv": "^16.0.0",
    "zod": "^3.22.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "typescript": "^5.0.0"
  }
}
```

---

## Status: IMPLEMENTED

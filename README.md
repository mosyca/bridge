# @mosyca/bridge

> Stateless MCP stdio server connecting Claude Desktop to any Mosyca Gateway.

[![npm](https://img.shields.io/npm/v/@mosyca/bridge)](https://www.npmjs.com/package/@mosyca/bridge)
[![License](https://img.shields.io/npm/l/@mosyca/bridge)](LICENSE)

---

## Who is this for?

Senior PHP/Symfony engineers running a [Mosyca](https://github.com/mosyca/core)
Gateway who want Claude Desktop or Claude Code to call their plugins directly via MCP.
You already have a running Gateway (`/api/mcp/tools` returns tools). This package
is the two-line glue between it and Claude Desktop.

---

## Requirements

- Node.js 18+
- A running Mosyca Gateway (V0.5+)

---

## Installation

```bash
npm install -g @mosyca/bridge
```

Or use without installing:

```bash
npx @mosyca/bridge
```

---

## Claude Desktop Configuration

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`
(macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "mosyca": {
      "command": "npx",
      "args": ["-y", "@mosyca/bridge"],
      "env": {
        "MOSYCA_URL": "https://your-mosyca-gateway.com"
      }
    }
  }
}
```

Restart Claude Desktop. Your plugins appear as MCP tools immediately.

---

## Environment Variables

| Variable       | Required | Default | Description                                      |
|----------------|----------|---------|--------------------------------------------------|
| `MOSYCA_URL`   | ✅ yes   | —       | Gateway base URL, e.g. `https://mosyca.ddev.site` |
| `MOSYCA_TOKEN` | no       | —       | Bearer token for authenticated requests (V0.7+)  |
| `MOSYCA_POLL`  | no       | `30`    | Tool list cache TTL in seconds                   |

---

## How it works

```
Claude Desktop
    │  MCP stdio (JSON-RPC)
    ▼
@mosyca/bridge (server.mjs)
    │  HTTP — GET /api/mcp/tools
    │  HTTP — POST /api/plugins/{connector}/{resource}/{action}/run
    ▼
Mosyca Gateway (PHP/Symfony + API Platform)
    │
    ▼
Your PluginInterface implementations
```

`tools/list` → fetches `/api/mcp/tools` (TTL-cached, default 30 s).  
`tools/call` → maps `core_system_ping` → `POST /api/plugins/core/system/ping/run`.

The bridge is stateless. It holds no sessions, no business logic, no state.
Restart it anytime without side effects.

---

## Troubleshooting

**Claude Desktop shows no tools**  
→ Check that `MOSYCA_URL` is reachable: `curl $MOSYCA_URL/api/mcp/tools`  
→ Make sure the Gateway has plugins registered: `bin/console mosyca:plugin:list`

**Tool call returns "Plugin not found"**  
→ The MCP tool name `core_system_ping` maps to plugin `core:system:ping`.
  Verify with `bin/console mosyca:plugin:show core:system:ping`.

**Bridge exits immediately**  
→ `MOSYCA_URL` is not set. Check your `claude_desktop_config.json`.

**Authentication errors (V0.7+)**  
→ Set `MOSYCA_TOKEN` to a valid MCP token issued by `mosyca:vault:generate-mcp-token`.

---

## Links

- **Core:** [github.com/mosyca/core](https://github.com/mosyca/core)
- **Source:** [github.com/mosyca/bridge](https://github.com/mosyca/bridge)
- **npm:** [npmjs.com/package/@mosyca/bridge](https://www.npmjs.com/package/@mosyca/bridge)

---

## License

MIT © Roland Urban

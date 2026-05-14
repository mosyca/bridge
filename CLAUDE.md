# @mosyca/bridge – Claude Code Context

Node.js ES module. Dumb proxy transport adapter. Zero business logic.

## Architecture (V0.13c)

The bridge is a pure stdio-to-HTTP tunnel. It reads JSON-RPC 2.0 messages
line-by-line from `stdin` and forwards each one verbatim to the Mosyca Core
endpoint via `POST /api/v1/mcp/rpc`. The HTTP response text is written
directly to `stdout` followed by `\n`.

Discovery, execution, schema translation, and tenant injection all happen
inside the PHP Core (`McpRpcController`). The bridge has no knowledge of
MCP methods, tool schemas, or payload structure.

## Structure

```
server.mjs               ← entry point — wires readline → processLine → stdout
src/
  proxy-handler.mjs      ← createHandler() factory (injectable fetch for tests)
test/
  proxy-handler.test.mjs ← 16 unit tests (4 suites)
```

## Quality Commands

```bash
# Run from bridge/ directory
npm test                           # node --test (16 unit tests, zero deps)

# Manual smoke test (DDEV must be running)
MOSYCA_URL=https://mosyca.ddev.site node server.mjs
# → stderr: [mosyca-bridge] ready — proxying to https://mosyca.ddev.site/api/v1/mcp/rpc
# Then pipe a JSON-RPC line:
# echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | MOSYCA_URL=https://mosyca.ddev.site node server.mjs
```

## Critical Invariant

**stdout = MCP protocol only. Never write to it directly.**

All logging: `process.stderr.write(...)`. Never `console.log()` — it writes
to stdout and silently breaks the MCP framing.

## Environment Variables

| Variable       | Required | Description |
|----------------|----------|-------------|
| `MOSYCA_URL`   | ✅ yes   | Base URL of the Mosyca installation, e.g. `https://mosyca.ddev.site` |
| `MOSYCA_TOKEN` | ❌ no    | Bearer token for authenticated requests (wired in V0.7) |

The target endpoint is always `$MOSYCA_URL/api/v1/mcp/rpc`.
No `MOSYCA_POLL` / TTL caching — the Core handles caching if needed.

## Error Handling

| Condition | JSON-RPC error code | id |
|-----------|---------------------|----|
| Invalid JSON on stdin | `-32700` Parse error | `null` |
| Network / fetch failure | `-32603` Internal error | from request |

HTTP 4xx/5xx from the Core are passed through as-is — the Core encodes all
errors inside a proper JSON-RPC envelope with HTTP 200.

## Dependencies

Zero runtime npm dependencies. Uses only Node.js built-ins:
- `node:readline` — stdin line reader
- `globalThis.fetch` — available since Node 18

## Completed Slices

```
V0.6    server.mjs, MosycaClient, ToolRegistry (TTL cache), 15 unit tests
V0.13c  Full rewrite: dumb proxy, zero dependencies, 16 unit tests
        Deleted: MosycaClient, ToolRegistry, @modelcontextprotocol/sdk
        Renamed: MOSYCA_POLL removed, target fixed to /api/v1/mcp/rpc
```

## Commit Convention

Conventional Commits: `feat(v0.x): ...`, `fix: ...`, `test: ...`, `chore: ...`
Commit and push after every completed slice.

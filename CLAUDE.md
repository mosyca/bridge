# @mosyca/bridge – Claude Code Context

Node.js ES module. Stateless MCP stdio server. No business logic.

## Structure

```
server.mjs               ← entry point (MCP stdio server)
src/
  mosyca-client.mjs      ← fetch wrapper to Mosyca Gateway
  tool-registry.mjs      ← TTL cache for tool list (default 30 s)
test/
  mosyca-client.test.mjs
  tool-registry.test.mjs
```

## Quality Commands

```bash
# Run from bridge/ directory
npm test                           # node --test (15 unit tests)

# Manual smoke test
MOSYCA_URL=https://mosyca.ddev.site node server.mjs
# → stderr: [mosyca-bridge] connecting to … / ready
```

## Critical Invariant

**stdout = MCP protocol only. Never write to it directly.**

All logging: `process.stderr.write(...)`. Never `console.log()` — it writes
to stdout and silently breaks the MCP framing.

## Name Conversion

MCP tool names use underscores; Gateway URLs use slashes:

```
core_system_ping          →  /api/plugins/core/system/ping/run
shopware_order_get-margin →  /api/plugins/shopware/order/get-margin/run
```

Rule: split on the first two underscores only. The action segment preserves
hyphens and any remaining underscores.

## Completed Slices

```
V0.6  server.mjs, MosycaClient, ToolRegistry (TTL cache, invalidate())
      15 unit tests, smoke-tested against DDEV
```

## What V0.7 Adds

```
MOSYCA_TOKEN env var already wired in MosycaClient (Authorization: Bearer).
V0.7 adds token issuance on the PHP side — no bridge changes needed.
```

## Commit Convention

Conventional Commits: `feat(v0.x): ...`, `fix: ...`, `test: ...`, `chore: ...`
Commit and push after every completed slice.

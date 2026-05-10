#!/usr/bin/env node

/**
 * @mosyca/bridge — Stateless MCP stdio server.
 *
 * Translates MCP tools/list and tools/call into Mosyca Gateway requests.
 * stdout is reserved for the MCP protocol — never write to it directly.
 * All logging goes to stderr.
 *
 * Environment variables:
 *   MOSYCA_URL    Gateway base URL (required)
 *                 Example: https://mosyca.ddev.site
 *   MOSYCA_TOKEN  Bearer token for authenticated requests (optional, V0.7+)
 *   MOSYCA_POLL   Tool list cache TTL in seconds (default: 30)
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { MosycaClient } from './src/mosyca-client.mjs';
import { ToolRegistry } from './src/tool-registry.mjs';

const log = (msg) => process.stderr.write(`[mosyca-bridge] ${msg}\n`);

// ── Config ────────────────────────────────────────────────────────────────────

const gatewayUrl = process.env.MOSYCA_URL;
if (!gatewayUrl) {
  process.stderr.write('[mosyca-bridge] FATAL: MOSYCA_URL is not set.\n');
  process.exit(1);
}

const token  = process.env.MOSYCA_TOKEN ?? null;
const pollMs = Number(process.env.MOSYCA_POLL ?? 30) * 1_000;

// ── Gateway client + tool cache ───────────────────────────────────────────────

const client   = new MosycaClient(gatewayUrl, token);
const registry = new ToolRegistry(client, pollMs);

// ── MCP server ────────────────────────────────────────────────────────────────

const server = new Server(
  { name: 'mosyca-bridge', version: '0.1.0' },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  log('tools/list');
  const tools = await registry.getTools();
  return { tools };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  log(`tools/call ${name}`);

  try {
    const result = await client.callTool(name, args ?? {});
    return {
      content: [{ type: 'text', text: buildText(result) }],
      isError: result.success === false,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log(`error calling ${name}: ${message}`);
    return {
      content: [{ type: 'text', text: `Error: ${message}` }],
      isError: true,
    };
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────

log(`connecting to ${gatewayUrl}`);
const transport = new StdioServerTransport();
await server.connect(transport);
log('ready');

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Build the MCP text content from a Gateway PluginResult.
 *
 * Returns the human-readable summary followed by the structured data block,
 * so Claude has both the narrative and the raw values available.
 *
 * @param {Record<string, unknown>} result
 * @returns {string}
 */
function buildText(result) {
  if (typeof result.summary === 'string' && result.summary) {
    const data = result.data !== undefined && result.data !== null
      ? '\n\n' + JSON.stringify(result.data, null, 2)
      : '';
    return result.summary + data;
  }
  return JSON.stringify(result, null, 2);
}

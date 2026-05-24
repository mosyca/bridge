#!/usr/bin/env node

/**
 * @mosyca/bridge — Dumb proxy transport adapter (V0.13c).
 *
 * Reads JSON-RPC 2.0 messages line-by-line from stdin and forwards each one
 * verbatim via POST to the Mosyca Core endpoint. The HTTP response text is
 * written directly to stdout followed by a newline.
 *
 * No business logic lives here. Discovery, execution, schema translation, and
 * tenant injection are all handled by the PHP Core (McpRpcController).
 *
 * Environment variables:
 *   MOSYCA_URL    Base URL of the Mosyca installation (required)
 *                 Example: https://mosyca.ddev.site
 *   MOSYCA_TOKEN  Bearer token for authenticated requests (optional, V0.7+)
 *
 * stdout is reserved for the MCP protocol — never write to it directly.
 * All diagnostic output goes to stderr.
 */

import { createInterface } from 'node:readline';
import { createHandler } from './src/proxy-handler.mjs';

const log = (msg) => process.stderr.write(`[mosyca-bridge] ${msg}\n`);

// ── Config ────────────────────────────────────────────────────────────────────

const baseUrl = process.env.MOSYCA_URL;
if (!baseUrl) {
  process.stderr.write('[mosyca-bridge] FATAL: MOSYCA_URL is not set.\n');
  process.exit(1);
}

const rpcUrl = baseUrl.replace(/\/$/, '') + '/mosyca/api/v1/mcp/rpc';
const token  = process.env.MOSYCA_TOKEN ?? null;

/** @returns {Record<string, string>} */
function getHeaders() {
  /** @type {Record<string, string>} */
  const h = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

// ── Proxy loop ────────────────────────────────────────────────────────────────

const processLine = createHandler(rpcUrl, getHeaders, globalThis.fetch, log);

log(`ready — proxying to ${rpcUrl}`);

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on('line', async (line) => {
  const output = await processLine(line);
  if (output !== null) {
    process.stdout.write(output + '\n');
  }
});

rl.on('close', () => {
  log('stdin closed — exiting');
});

import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { MosycaClient } from '../src/mosyca-client.mjs';

// ── fetch mock helpers ────────────────────────────────────────────────────────

let capturedUrl;
let capturedOptions;

/** @param {unknown} body  @param {number} status */
function mockFetch(body, status = 200) {
  const json = JSON.stringify(body);
  globalThis.fetch = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: status === 200 ? 'OK' : 'Error',
      text: async () => json,
    };
  };
}

let originalFetch;
beforeEach(() => { originalFetch = globalThis.fetch; });
afterEach(() => { globalThis.fetch = originalFetch; });

// ── listTools ─────────────────────────────────────────────────────────────────

describe('MosycaClient.listTools', () => {
  it('calls GET /api/mcp/tools and returns parsed JSON', async () => {
    const tools = [{ name: 'core_system_ping', description: 'ping', inputSchema: {} }];
    mockFetch(tools);

    const client = new MosycaClient('https://example.com');
    const result = await client.listTools();

    assert.equal(capturedUrl, 'https://example.com/api/mcp/tools');
    assert.deepEqual(result, tools);
  });

  it('strips trailing slash from base URL', async () => {
    mockFetch([]);
    const client = new MosycaClient('https://example.com/');
    await client.listTools();
    assert.equal(capturedUrl, 'https://example.com/api/mcp/tools');
  });

  it('throws on non-2xx response', async () => {
    mockFetch({ detail: 'not found' }, 404);
    const client = new MosycaClient('https://example.com');
    await assert.rejects(() => client.listTools(), /Gateway 404/);
  });

  it('adds Authorization header when token is set', async () => {
    mockFetch([]);
    const client = new MosycaClient('https://example.com', 'tok_secret');
    await client.listTools();
    assert.equal(capturedOptions.headers['Authorization'], 'Bearer tok_secret');
  });

  it('omits Authorization header when no token', async () => {
    mockFetch([]);
    const client = new MosycaClient('https://example.com');
    await client.listTools();
    assert.equal(capturedOptions.headers['Authorization'], undefined);
  });
});

// ── callTool ──────────────────────────────────────────────────────────────────

describe('MosycaClient.callTool', () => {
  it('calls POST /api/plugins/{connector}/{resource}/{action}/run', async () => {
    mockFetch({ success: true, summary: 'pong', data: { pong: 'pong' } });
    const client = new MosycaClient('https://example.com');
    await client.callTool('core_system_ping', {});
    assert.equal(capturedUrl, 'https://example.com/api/plugins/core/system/ping/run');
    assert.equal(capturedOptions.method, 'POST');
  });

  it('handles action segments with hyphens (shopware_order_get-margin)', async () => {
    mockFetch({ success: true, summary: 'margin: 42%', data: {} });
    const client = new MosycaClient('https://example.com');
    await client.callTool('shopware_order_get-margin', { order_id: '123' });
    assert.equal(capturedUrl, 'https://example.com/api/plugins/shopware/order/get-margin/run');
  });

  it('passes args in the request body', async () => {
    mockFetch({ success: true, summary: 'echo: hello', data: { message: 'hello' } });
    const client = new MosycaClient('https://example.com');
    await client.callTool('core_system_echo', { message: 'hello' });
    const body = JSON.parse(capturedOptions.body);
    assert.deepEqual(body.args, { message: 'hello' });
  });

  it('throws for tool names with fewer than 3 segments', async () => {
    const client = new MosycaClient('https://example.com');
    await assert.rejects(
      () => client.callTool('core_system', {}),
      /Invalid MCP tool name/,
    );
  });

  it('returns the parsed Gateway response', async () => {
    const gw = { success: true, summary: '✅ pong', data: { pong: 'pong' } };
    mockFetch(gw);
    const client = new MosycaClient('https://example.com');
    const result = await client.callTool('core_system_ping', {});
    assert.deepEqual(result, gw);
  });
});

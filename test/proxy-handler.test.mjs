import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../src/proxy-handler.mjs';

// ── helpers ───────────────────────────────────────────────────────────────────

const RPC_URL = 'https://example.com/api/v1/mcp/rpc';

/** @param {string} responseText @param {number} [status] */
function mockFetch(responseText, status = 200) {
  let lastUrl;
  let lastOptions;

  const fetchFn = async (url, options) => {
    lastUrl = url;
    lastOptions = options;
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => responseText,
    };
  };

  fetchFn.lastUrl = () => lastUrl;
  fetchFn.lastOptions = () => lastOptions;

  return fetchFn;
}

function makeHandler(fetchFn, token = null) {
  const getHeaders = () => {
    /** @type {Record<string, string>} */
    const h = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  };
  return createHandler(RPC_URL, getHeaders, fetchFn);
}

// ── blank / whitespace lines ──────────────────────────────────────────────────

describe('proxy-handler — blank lines', () => {
  it('returns null for an empty line', async () => {
    const handler = makeHandler(mockFetch(''));
    const result = await handler('');
    assert.equal(result, null);
  });

  it('returns null for a whitespace-only line', async () => {
    const handler = makeHandler(mockFetch(''));
    const result = await handler('   ');
    assert.equal(result, null);
  });
});

// ── valid JSON forwarding ─────────────────────────────────────────────────────

describe('proxy-handler — valid JSON forwarding', () => {
  it('calls fetch with the correct RPC URL', async () => {
    const fetch = mockFetch('{"jsonrpc":"2.0","id":1,"result":{}}');
    const handler = makeHandler(fetch);
    await handler('{"jsonrpc":"2.0","id":1,"method":"tools/list"}');
    assert.equal(fetch.lastUrl(), RPC_URL);
  });

  it('sends POST method', async () => {
    const fetch = mockFetch('{}');
    const handler = makeHandler(fetch);
    await handler('{"jsonrpc":"2.0","id":1,"method":"tools/list"}');
    assert.equal(fetch.lastOptions().method, 'POST');
  });

  it('forwards the raw input text as body — no re-serialisation', async () => {
    const fetch = mockFetch('{}');
    const handler = makeHandler(fetch);
    const raw = '{"jsonrpc":"2.0","id":1,"method":"tools/list"}';
    await handler(raw);
    assert.equal(fetch.lastOptions().body, raw);
  });

  it('returns the response text exactly as received', async () => {
    const expected = '{"jsonrpc":"2.0","id":1,"result":{"tools":[]}}';
    const fetch = mockFetch(expected);
    const handler = makeHandler(fetch);
    const result = await handler('{"jsonrpc":"2.0","id":1,"method":"tools/list"}');
    assert.equal(result, expected);
  });

  it('includes Content-Type and Accept headers', async () => {
    const fetch = mockFetch('{}');
    const handler = makeHandler(fetch);
    await handler('{"jsonrpc":"2.0","id":1,"method":"tools/list"}');
    const h = fetch.lastOptions().headers;
    assert.equal(h['Content-Type'], 'application/json');
    assert.equal(h['Accept'], 'application/json');
  });

  it('includes Authorization header when token is set', async () => {
    const fetch = mockFetch('{}');
    const handler = makeHandler(fetch, 'tok_secret');
    await handler('{"jsonrpc":"2.0","id":1,"method":"tools/list"}');
    assert.equal(fetch.lastOptions().headers['Authorization'], 'Bearer tok_secret');
  });

  it('omits Authorization header when no token', async () => {
    const fetch = mockFetch('{}');
    const handler = makeHandler(fetch, null);
    await handler('{"jsonrpc":"2.0","id":1,"method":"tools/list"}');
    assert.equal(fetch.lastOptions().headers['Authorization'], undefined);
  });

  it('handles non-2xx HTTP status transparently — passes through response text', async () => {
    // The proxy does not inspect the HTTP status; the Core encodes errors in JSON-RPC.
    const errorText = '{"jsonrpc":"2.0","id":1,"error":{"code":-32601,"message":"Method not found"}}';
    const fetch = mockFetch(errorText, 200); // Core always returns 200
    const handler = makeHandler(fetch);
    const result = await handler('{"jsonrpc":"2.0","id":1,"method":"tools/bad"}');
    assert.equal(result, errorText);
  });

  it('returns null for HTTP 204 — server silently acknowledged a Notification', async () => {
    // JSON-RPC 2.0 §5: Notifications (requests without "id") must not produce MCP stdout output.
    // The PHP Core returns HTTP 204; the proxy must return null so server.mjs skips stdout write.
    const fetch = mockFetch('', 204);
    const handler = makeHandler(fetch);
    const result = await handler('{"jsonrpc":"2.0","method":"notifications/initialized"}');
    assert.equal(result, null);
  });
});

// ── parse error (-32700) ──────────────────────────────────────────────────────

describe('proxy-handler — parse errors', () => {
  it('returns -32700 for invalid JSON without calling fetch', async () => {
    let fetchCalled = false;
    const fetchFn = async () => { fetchCalled = true; return { text: async () => '' }; };
    const handler = createHandler(RPC_URL, () => ({}), fetchFn);
    const result = await handler('{not valid json}');

    assert.equal(fetchCalled, false);
    const parsed = JSON.parse(result);
    assert.equal(parsed.error.code, -32700);
    assert.equal(parsed.id, null);
  });

  it('returns -32700 for a plain string (not JSON object)', async () => {
    const handler = createHandler(RPC_URL, () => ({}), async () => ({ text: async () => '' }));
    const result = await handler('just a string');
    const parsed = JSON.parse(result);
    assert.equal(parsed.error.code, -32700);
  });

  it('parse error response has jsonrpc 2.0', async () => {
    const handler = createHandler(RPC_URL, () => ({}), async () => ({ text: async () => '' }));
    const result = await handler('bad json!!!');
    const parsed = JSON.parse(result);
    assert.equal(parsed.jsonrpc, '2.0');
  });
});

// ── network error (-32603) ────────────────────────────────────────────────────

describe('proxy-handler — network errors', () => {
  it('returns -32603 when fetch throws', async () => {
    const fetchFn = async () => { throw new Error('ECONNREFUSED'); };
    const handler = createHandler(RPC_URL, () => ({}), fetchFn);
    const result = await handler('{"jsonrpc":"2.0","id":7,"method":"tools/list"}');
    const parsed = JSON.parse(result);
    assert.equal(parsed.error.code, -32603);
    assert.match(parsed.error.message, /ECONNREFUSED/);
  });

  it('preserves the original id in network error response', async () => {
    const fetchFn = async () => { throw new Error('timeout'); };
    const handler = createHandler(RPC_URL, () => ({}), fetchFn);
    const result = await handler('{"jsonrpc":"2.0","id":42,"method":"tools/call"}');
    const parsed = JSON.parse(result);
    assert.equal(parsed.id, 42);
    assert.equal(parsed.error.code, -32603);
  });

  it('uses null id in network error when id is absent', async () => {
    const fetchFn = async () => { throw new Error('timeout'); };
    const handler = createHandler(RPC_URL, () => ({}), fetchFn);
    const result = await handler('{"jsonrpc":"2.0","method":"tools/list"}');
    const parsed = JSON.parse(result);
    assert.equal(parsed.id, null);
  });
});

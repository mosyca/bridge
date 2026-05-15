/**
 * Proxy handler factory (V0.13d).
 *
 * Returns an async function that processes a single raw JSON-RPC 2.0 line:
 *   1. Validates it as JSON — returns a -32700 error string on failure.
 *   2. POSTs the raw text verbatim to the Core endpoint.
 *   3. Returns the HTTP response text directly.
 *   4. Returns null for HTTP 204 (server silently acknowledged a Notification).
 *   5. Returns a -32603 error string on network failure.
 *
 * Blank lines and HTTP 204 responses resolve to null (caller skips stdout write).
 * fetch and errLog are injectable so tests never make real HTTP requests or
 * write to process.stderr.
 *
 * @param {string}   rpcUrl      Full URL of the JSON-RPC 2.0 endpoint
 * @param {() => Record<string, string>} getHeaders  Returns request headers
 * @param {typeof globalThis.fetch} [fetchFn]  Defaults to globalThis.fetch
 * @param {(msg: string) => void} [errLog]  Stderr logger (defaults to no-op)
 *
 * @returns {(line: string) => Promise<string | null>}
 */
export function createHandler(rpcUrl, getHeaders, fetchFn = globalThis.fetch, errLog = () => {}) {
  return async function processLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return null;

    // Validate JSON and extract id for use in any error response.
    let id = null;
    try {
      const parsed = JSON.parse(trimmed);
      id = (parsed !== null && typeof parsed === 'object' && 'id' in parsed)
        ? parsed.id
        : null;
    } catch {
      return JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' },
      });
    }

    // Forward the raw text — no re-serialisation, completely transparent.
    try {
      const res = await fetchFn(rpcUrl, {
        method: 'POST',
        headers: getHeaders(),
        body: trimmed,
      });
      // HTTP 204 = server acknowledged a Notification silently.
      // JSON-RPC 2.0 §5: Notifications must not produce output on the MCP stdout.
      if (res.status === 204) return null;
      return await res.text();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errLog(`fetch error (id=${JSON.stringify(id)}): ${message}`);
      return JSON.stringify({
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: `Internal error: ${message}` },
      });
    }
  };
}

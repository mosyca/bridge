/**
 * Proxy handler factory (V0.13c).
 *
 * Returns an async function that processes a single raw JSON-RPC 2.0 line:
 *   1. Validates it as JSON — returns a -32700 error string on failure.
 *   2. POSTs the raw text verbatim to the Core endpoint.
 *   3. Returns the HTTP response text directly.
 *   4. Returns a -32603 error string on network failure.
 *
 * Blank lines resolve to null (caller skips stdout write).
 * fetch is injectable so tests never make real HTTP requests.
 *
 * @param {string}   rpcUrl      Full URL of the JSON-RPC 2.0 endpoint
 * @param {() => Record<string, string>} getHeaders  Returns request headers
 * @param {typeof globalThis.fetch} [fetchFn]  Defaults to globalThis.fetch
 *
 * @returns {(line: string) => Promise<string | null>}
 */
export function createHandler(rpcUrl, getHeaders, fetchFn = globalThis.fetch) {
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
      return await res.text();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return JSON.stringify({
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: `Internal error: ${message}` },
      });
    }
  };
}

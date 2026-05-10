/**
 * ToolRegistry — TTL cache for the Mosyca tool list.
 *
 * Fetches lazily on first access and after the TTL expires.
 * Avoids a Gateway round-trip on every MCP tools/list call while keeping
 * the list fresh when new plugins are registered at runtime.
 */
export class ToolRegistry {
  /** @type {import('./mosyca-client.mjs').MosycaClient} */
  #client;

  /** @type {Array<object> | null} */
  #tools = null;

  /** @type {number} */
  #fetchedAt = 0;

  /** @type {number} TTL in milliseconds */
  #ttlMs;

  /**
   * @param {import('./mosyca-client.mjs').MosycaClient} client
   * @param {number} ttlMs  Cache TTL in milliseconds (default: 30 000)
   */
  constructor(client, ttlMs = 30_000) {
    this.#client = client;
    this.#ttlMs = ttlMs;
  }

  /**
   * Return the cached tool list, refreshing from the Gateway if stale.
   *
   * @returns {Promise<Array<object>>}
   */
  async getTools() {
    if (this.#tools === null || Date.now() - this.#fetchedAt > this.#ttlMs) {
      this.#tools = await this.#client.listTools();
      this.#fetchedAt = Date.now();
    }
    return this.#tools;
  }

  /**
   * Force a refresh on the next getTools() call.
   * Useful after registering a new plugin at runtime.
   */
  invalidate() {
    this.#tools = null;
    this.#fetchedAt = 0;
  }
}

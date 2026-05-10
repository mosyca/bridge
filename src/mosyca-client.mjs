/**
 * MosycaClient — fetch wrapper for the Mosyca Gateway.
 *
 * Handles tool discovery (GET /api/mcp/tools) and plugin execution
 * (POST /api/plugins/{connector}/{resource}/{action}/run).
 *
 * Name conversion between MCP and Gateway:
 *   core_system_ping          ↔  /api/plugins/core/system/ping
 *   shopware_order_get-margin ↔  /api/plugins/shopware/order/get-margin
 *
 * The first two underscores are the connector/resource separators.
 * Everything after the second underscore is the action (may contain hyphens).
 */
export class MosycaClient {
  /** @type {string} */
  #baseUrl;

  /** @type {string | null} */
  #token;

  /**
   * @param {string} baseUrl  Gateway base URL, e.g. https://mosyca.ddev.site
   * @param {string | null} token  Bearer token for auth (optional, V0.7+)
   */
  constructor(baseUrl, token = null) {
    this.#baseUrl = baseUrl.replace(/\/$/, '');
    this.#token = token;
  }

  /**
   * Fetch the MCP tool list from GET /api/mcp/tools.
   *
   * @returns {Promise<Array<{name: string, description: string, inputSchema: object}>>}
   */
  async listTools() {
    return this.#get('/api/mcp/tools');
  }

  /**
   * Execute a plugin via POST /api/plugins/{connector}/{resource}/{action}/run.
   *
   * @param {string} mcpName  MCP tool name, e.g. core_system_ping
   * @param {Record<string, unknown>} args
   * @returns {Promise<{success: boolean, summary: string, data: unknown}>}
   */
  async callTool(mcpName, args) {
    const path = this.#mcpNameToPath(mcpName);
    return this.#post(`/api/plugins/${path}/run`, { args });
  }

  /**
   * Convert MCP tool name to Gateway URL path segments.
   *
   * @param {string} mcpName
   * @returns {string}  e.g. "core/system/ping"
   */
  #mcpNameToPath(mcpName) {
    const parts = mcpName.split('_');
    if (parts.length < 3) {
      throw new Error(
        `Invalid MCP tool name: '${mcpName}' — expected connector_resource_action`,
      );
    }
    const [connector, resource, ...rest] = parts;
    return `${connector}/${resource}/${rest.join('_')}`;
  }

  /**
   * @param {string} path
   * @returns {Promise<unknown>}
   */
  async #get(path) {
    const res = await fetch(this.#baseUrl + path, { headers: this.#headers() });
    return this.#parse(res);
  }

  /**
   * @param {string} path
   * @param {unknown} body
   * @returns {Promise<unknown>}
   */
  async #post(path, body) {
    const res = await fetch(this.#baseUrl + path, {
      method: 'POST',
      headers: this.#headers(),
      body: JSON.stringify(body),
    });
    return this.#parse(res);
  }

  /** @returns {Record<string, string>} */
  #headers() {
    /** @type {Record<string, string>} */
    const h = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (this.#token) {
      h['Authorization'] = `Bearer ${this.#token}`;
    }
    return h;
  }

  /**
   * @param {Response} res
   * @returns {Promise<unknown>}
   */
  async #parse(res) {
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Gateway ${res.status} ${res.statusText}: ${text.slice(0, 500)}`);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`Gateway returned non-JSON: ${text.slice(0, 200)}`);
    }
  }
}

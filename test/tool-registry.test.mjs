import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ToolRegistry } from '../src/tool-registry.mjs';

const TOOLS = [{ name: 'core_system_ping', description: 'ping', inputSchema: {} }];

/** @param {object[]} tools */
function makeClient(tools = TOOLS) {
  let callCount = 0;
  return {
    async listTools() {
      callCount++;
      return tools;
    },
    get callCount() { return callCount; },
  };
}

describe('ToolRegistry', () => {
  it('fetches tools from client on first call', async () => {
    const client = makeClient();
    const reg = new ToolRegistry(client, 10_000);

    const result = await reg.getTools();

    assert.equal(client.callCount, 1);
    assert.deepEqual(result, TOOLS);
  });

  it('returns cached result within TTL without re-fetching', async () => {
    const client = makeClient();
    const reg = new ToolRegistry(client, 10_000);

    await reg.getTools();
    await reg.getTools();
    await reg.getTools();

    assert.equal(client.callCount, 1);
  });

  it('re-fetches after TTL expires', async () => {
    const client = makeClient();
    const reg = new ToolRegistry(client, 1); // 1 ms TTL

    await reg.getTools();
    await new Promise((r) => setTimeout(r, 5)); // wait > 1 ms
    await reg.getTools();

    assert.equal(client.callCount, 2);
  });

  it('re-fetches after invalidate()', async () => {
    const client = makeClient();
    const reg = new ToolRegistry(client, 10_000);

    await reg.getTools();
    reg.invalidate();
    await reg.getTools();

    assert.equal(client.callCount, 2);
  });

  it('returns updated tools after invalidate', async () => {
    const updated = [{ name: 'core_system_echo', description: 'echo', inputSchema: {} }];
    let call = 0;
    const client = { async listTools() { return call++ === 0 ? TOOLS : updated; } };
    const reg = new ToolRegistry(client, 10_000);

    const first = await reg.getTools();
    reg.invalidate();
    const second = await reg.getTools();

    assert.deepEqual(first, TOOLS);
    assert.deepEqual(second, updated);
  });
});

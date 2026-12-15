import { describe, it, expect } from 'vitest';
import path from 'path';
import { fileURLToPath } from 'url';
import { RpcRouter } from '../src/rpcRouter';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('RpcRouter params', () => {
  it('passes the schema-parsed params to the handler', async () => {
    const router = new RpcRouter();
    await router.loadHandlers(path.join(__dirname, 'fixtures'));
    const response = await router.handleRequest({
      jsonrpc: '2.0',
      method: 'echo',
      params: { name: 'abc' },
      id: 1,
    });
    expect(response).toEqual({ jsonrpc: '2.0', result: 'ABC', id: 1 });
  });
});

import { describe, expect, it, jest } from '@jest/globals';
import type { PinoLogger } from 'nestjs-pino';
import { AppException } from '../../common/errors/app.exception.js';
import type { CatalogService } from '../catalog/catalog.service.js';
import type { AgentToolsService } from './agent-tools.service.js';
import { CatalogToolsService } from './catalog-tools.service.js';
import { McpServerService } from './mcp-server.service.js';

const VARIANT_ID = '019b3a4e-7c1d-7f00-8000-0123456789ab';

function setup(catalog: Partial<CatalogService>) {
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const service = new McpServerService(
    new CatalogToolsService(catalog as CatalogService),
    { tools: [] } as unknown as AgentToolsService,
    logger as unknown as PinoLogger,
  );
  const send = async (method: string, params: unknown) => {
    const request = new Request('http://mcp.internal/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'x-request-id': 'req-1',
      },
    });
    return (await service.handle(request, { jsonrpc: '2.0', id: 1, method, params }, null)).text();
  };
  const call = (name: string, args: unknown) => send('tools/call', { name, arguments: args });
  return { call, logger };
}

describe('McpServerService audit log', () => {
  it('records the tool, request id, outcome and resources', async () => {
    const { call, logger } = setup({
      getVariantInventory: async () => ({
        variantId: VARIANT_ID,
        sku: 'TR-9',
        availability: 'IN_STOCK',
        quantityRemaining: null,
      }),
    });
    await call('check_product_inventory', { variantId: VARIANT_ID });
    expect(logger.info).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith(
      {
        event: 'mcp.tool_call',
        tool: 'check_product_inventory',
        caller: 'anonymous',
        requestId: 'req-1',
        outcome: 'OK',
        durationMs: expect.any(Number),
        resourceIds: [VARIANT_ID],
      },
      'MCP tool call',
    );
  });

  it('records expected errors and rejected arguments by code', async () => {
    const { call, logger } = setup({
      getProduct: async () => {
        throw AppException.notFound('Product not found');
      },
    });
    await call('get_product_details', { product: 'nope' });
    await call('get_product_details', { product: '../etc' });
    expect(logger.info.mock.calls.map(([line]) => (line as { outcome: string }).outcome)).toEqual([
      'NOT_FOUND',
      'VALIDATION_FAILED',
    ]);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('never logs the search text', async () => {
    const { call, logger } = setup({
      listProducts: async () => ({ items: [], page: 1, pageSize: 10, total: 0 }),
    });
    await call('search_products', { query: 'gift for priya@example.com' });
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain('priya');
  });

  it('logs a malformed result of ours as an error but hides it from the agent', async () => {
    const { call, logger } = setup({
      getVariantInventory: async () => ({ sku: 42 }) as never,
    });
    const body = await call('check_product_inventory', { variantId: VARIANT_ID });
    expect(body).toContain('INTERNAL_ERROR');
    expect(body).not.toContain('sku');
    expect(logger.error).toHaveBeenCalledTimes(1);
  });
});

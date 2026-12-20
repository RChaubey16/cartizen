import { describe, expect, it, jest } from '@jest/globals';
import type { AccessTokenScope } from '@cartizen/contracts';
import type { CartService } from '../cart/cart.service.js';
import { AgentCartService } from './agent-cart.service.js';
import { AgentCheckoutService } from './agent-checkout.service.js';

/** The MCP server hides tools the token doesn't allow, so the services are tested directly. */
describe('agent services without the scope', () => {
  const agent = (scopes: AccessTokenScope[]) => ({
    userId: 'user',
    tokenId: 'token',
    tokenName: 'Agent',
    requestId: 'request',
    scopes,
  });
  const forbidden = { code: 'FORBIDDEN' };
  const getCart = jest.fn();
  const carts = { getCart } as unknown as CartService;

  it('refuse every cart action', async () => {
    const service = new AgentCartService(carts);
    const caller = agent(['orders:read', 'checkout:initiate']);
    await expect(service.getCart(caller)).rejects.toMatchObject(forbidden);
    await expect(service.createCart(caller)).rejects.toMatchObject(forbidden);
    await expect(service.addItem(caller, { variantId: 'v', quantity: 1 })).rejects.toMatchObject(
      forbidden,
    );
    await expect(service.updateItem(caller, 'i', 1)).rejects.toMatchObject(forbidden);
    await expect(service.removeItem(caller, 'i')).rejects.toMatchObject(forbidden);
    expect(getCart).not.toHaveBeenCalled();
  });

  it('refuse preparing a checkout and reading orders', async () => {
    const unused = {} as never;
    const service = new AgentCheckoutService(unused, carts, unused, unused, unused);
    await expect(service.begin(agent(['cart:write']))).rejects.toMatchObject(forbidden);
    await expect(
      service.getStatus(agent(['cart:write']), { orderNumber: 'CZ-1' }),
    ).rejects.toMatchObject(forbidden);
    expect(getCart).not.toHaveBeenCalled();
  });
});

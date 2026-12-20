import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Order } from '@cartizen/contracts';
import { registerUser, type TestSession } from './auth.js';
import { resetRedis } from './database.js';

/** A customer with a saved address. */
export type Shopper = { session: TestSession; addressId: string };

/**
 * Registers a customer and saves an address for them. Resets rate limits first, since
 * registration is limited per IP. Throws if the address can't be saved.
 *
 * @param app - The test application.
 * @returns The customer's session and address id.
 */
export async function createShopper(app: NestFastifyApplication): Promise<Shopper> {
  await resetRedis(app);
  const session = await registerUser(app);
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/me/addresses',
    headers: session.headers,
    payload: {
      recipientName: 'Priya K',
      phone: '+91 98765 43210',
      line1: '12 MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560001',
    },
  });
  if (response.statusCode !== 201) throw new Error(`address failed: ${response.body}`);
  return { session, addressId: response.json().id };
}

/**
 * Puts one variant in the customer's cart and checks out. Throws if either step fails.
 *
 * @param app - The test application.
 * @param shopper - The customer.
 * @param variantId - The variant to buy.
 * @param quantity - How many units.
 * @returns The order, waiting for payment.
 */
export async function placeOrder(
  app: NestFastifyApplication,
  { session, addressId }: Shopper,
  variantId: string,
  quantity = 1,
): Promise<Order> {
  const added = await app.inject({
    method: 'POST',
    url: '/api/v1/cart/items',
    headers: session.headers,
    payload: { variantId, quantity },
  });
  if (added.statusCode !== 200) throw new Error(`add to cart failed: ${added.body}`);
  const placed = await app.inject({
    method: 'POST',
    url: '/api/v1/checkout',
    headers: { ...session.headers, 'idempotency-key': randomUUID() },
    payload: { addressId },
  });
  if (placed.statusCode !== 201) throw new Error(`checkout failed: ${placed.body}`);
  return placed.json<Order>();
}

import { Injectable } from '@nestjs/common';
import {
  AddItemToCartInputSchema,
  BeginCheckoutOutputSchema,
  GetOrderStatusInputSchema,
  GetOrderStatusOutputSchema,
  type McpCart,
  McpCartSchema,
  McpNoInputSchema,
  RemoveCartItemInputSchema,
  UpdateCartItemInputSchema,
} from '@cartizen/contracts';
import { AppConfig } from '../../config/app-config.js';
import { AgentCartService } from '../agents/agent-cart.service.js';
import { AgentCheckoutService } from '../agents/agent-checkout.service.js';
import { defineAgentTool, type McpTool } from './mcp-tool.js';
import { toMcpCart, toMcpMoney, toMcpOrderStatus } from './mcp.mapper.js';

/**
 * Names the cart a result is about, for the audit log.
 *
 * @param cart - The mapped cart.
 * @returns The cart id, or nothing while the user has no cart.
 */
const cartResourceIds = (cart: McpCart) => (cart.id ? [cart.id] : []);

/**
 * The tools that act for a user. Like the catalogue tools they only map input and output;
 * scopes, ownership and auditing are handled by the agent services.
 */
@Injectable()
export class AgentToolsService {
  readonly tools: readonly McpTool[];

  constructor(
    private readonly carts: AgentCartService,
    private readonly checkouts: AgentCheckoutService,
    private readonly config: AppConfig,
  ) {
    this.tools = [...this.cartTools(), ...this.checkoutTools()];
  }

  /**
   * Declares the cart tools.
   *
   * @returns The tools, in the order agents see them.
   */
  private cartTools(): McpTool[] {
    const cart = {
      scope: 'cart:write',
      outputSchema: McpCartSchema,
      resourceIds: cartResourceIds,
    } as const;
    return [
      defineAgentTool({
        ...cart,
        name: 'get_cart',
        title: 'Get the cart',
        description:
          "Get the user's cart with live prices, stock and subtotal. Lines that cannot be bought " +
          'have an issue and are left out of the subtotal.',
        hints: { readOnly: true, idempotent: true },
        inputSchema: McpNoInputSchema,
        run: async (_input, agent) => toMcpCart(await this.carts.getCart(agent)),
      }),
      defineAgentTool({
        ...cart,
        name: 'create_cart',
        title: 'Create a cart',
        description:
          'Make sure the user has a cart. Returns the existing cart unchanged if there is one. ' +
          'Optional: add_item_to_cart also creates the cart.',
        hints: { readOnly: false, idempotent: true },
        inputSchema: McpNoInputSchema,
        run: async (_input, agent) => toMcpCart(await this.carts.createCart(agent)),
      }),
      defineAgentTool({
        ...cart,
        name: 'add_item_to_cart',
        title: 'Add an item to the cart',
        description:
          "Add units of a product variant to the user's cart, on top of any already there. After " +
          'an unclear failure, check get_cart before trying again, or the units are added twice.',
        hints: { readOnly: false, idempotent: false },
        inputSchema: AddItemToCartInputSchema,
        run: async (input, agent) => toMcpCart(await this.carts.addItem(agent, input)),
      }),
      defineAgentTool({
        ...cart,
        name: 'update_cart_item',
        title: 'Change a cart item',
        description: 'Set the quantity of one line in the cart.',
        hints: { readOnly: false, idempotent: true },
        inputSchema: UpdateCartItemInputSchema,
        run: async ({ itemId, quantity }, agent) =>
          toMcpCart(await this.carts.updateItem(agent, itemId, quantity)),
      }),
      defineAgentTool({
        ...cart,
        name: 'remove_cart_item',
        title: 'Remove a cart item',
        description: 'Remove one line from the cart.',
        hints: { readOnly: false, idempotent: true },
        inputSchema: RemoveCartItemInputSchema,
        run: async ({ itemId }, agent) => toMcpCart(await this.carts.removeItem(agent, itemId)),
      }),
    ];
  }

  /**
   * Declares the checkout and order tools.
   *
   * @returns The tools, in the order agents see them.
   */
  private checkoutTools(): McpTool[] {
    return [
      defineAgentTool({
        name: 'begin_checkout',
        title: 'Prepare a checkout',
        description:
          'Prepare a checkout of the current cart for the user to confirm. This does NOT place an ' +
          'order or reserve stock. Give the user the confirmUrl: only they can confirm, choose the ' +
          'address and pay. Changing the cart afterwards makes the checkout invalid; a new ' +
          'begin_checkout replaces the previous one.',
        hints: { readOnly: false, idempotent: false },
        scope: 'checkout:initiate',
        inputSchema: McpNoInputSchema,
        outputSchema: BeginCheckoutOutputSchema,
        run: async (_input, agent) => {
          const checkout = await this.checkouts.begin(agent);
          return {
            checkoutId: checkout.id,
            status: checkout.status,
            itemCount: checkout.itemCount,
            total: toMcpMoney(checkout.total),
            expiresAt: checkout.expiresAt,
            confirmUrl: new URL(
              `/checkout/confirm/${checkout.id}`,
              this.config.env.WEB_APP_URL,
            ).toString(),
            nextStep:
              'No order exists yet. Ask the user to open confirmUrl, review the items and confirm.',
          };
        },
        resourceIds: ({ checkoutId }) => [checkoutId],
      }),
      defineAgentTool({
        name: 'get_order_status',
        title: 'Get order status',
        description:
          "Get the status of one of the user's orders by orderNumber, or of a prepared checkout by " +
          'checkoutId (with the order, once the user confirmed it).',
        hints: { readOnly: true, idempotent: true },
        scope: 'orders:read',
        inputSchema: GetOrderStatusInputSchema,
        outputSchema: GetOrderStatusOutputSchema,
        run: async (input, agent) => {
          const { checkoutStatus, order } = await this.checkouts.getStatus(agent, input);
          return { checkoutStatus, order: order && toMcpOrderStatus(order) };
        },
        resourceIds: ({ order }) => (order ? [order.orderNumber] : []),
      }),
    ];
  }
}

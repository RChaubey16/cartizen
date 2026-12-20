import { Injectable } from '@nestjs/common';
import type { AddCartItemRequest, Cart } from '@cartizen/contracts';
import { CartService } from '../cart/cart.service.js';
import { type AgentContext, assertScope, toActor } from '../identity/agent-context.js';

/**
 * The user's cart, as an agent may use it. Checks the token's scope, then uses the same
 * CartService as the storefront; every change is audited with the token that made it.
 * All methods throw FORBIDDEN without the `cart:write` scope.
 */
@Injectable()
export class AgentCartService {
  constructor(private readonly carts: CartService) {}

  /**
   * Returns the user's cart.
   *
   * @param agent - The agent.
   * @returns The cart with live prices and stock.
   */
  async getCart(agent: AgentContext): Promise<Cart> {
    assertScope(agent, 'cart:write');
    return this.carts.getCart({ userId: agent.userId });
  }

  /**
   * Makes sure the user has a cart. An existing cart is returned as it is.
   *
   * @param agent - The agent.
   * @returns The user's cart.
   */
  async createCart(agent: AgentContext): Promise<Cart> {
    assertScope(agent, 'cart:write');
    return this.carts.openCart(toActor(agent));
  }

  /**
   * Adds units of a variant. Throws like CartService.addItem.
   *
   * @param agent - The agent.
   * @param input - The variant and how many units to add.
   * @returns The updated cart.
   */
  async addItem(agent: AgentContext, input: AddCartItemRequest): Promise<Cart> {
    assertScope(agent, 'cart:write');
    const { cart } = await this.carts.addItem({ userId: agent.userId }, input, toActor(agent));
    return cart;
  }

  /**
   * Sets a line's quantity. Throws like CartService.updateItem.
   *
   * @param agent - The agent.
   * @param itemId - The cart line.
   * @param quantity - The new quantity.
   * @returns The updated cart.
   */
  async updateItem(agent: AgentContext, itemId: string, quantity: number): Promise<Cart> {
    assertScope(agent, 'cart:write');
    return this.carts.updateItem({ userId: agent.userId }, itemId, quantity, toActor(agent));
  }

  /**
   * Removes a line. Throws like CartService.removeItem.
   *
   * @param agent - The agent.
   * @param itemId - The cart line.
   * @returns The updated cart.
   */
  async removeItem(agent: AgentContext, itemId: string): Promise<Cart> {
    assertScope(agent, 'cart:write');
    return this.carts.removeItem({ userId: agent.userId }, itemId, toActor(agent));
  }
}

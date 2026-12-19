import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type AddCartItemRequest,
  AddCartItemRequestSchema,
  type Cart,
  CartItemIdParamSchema,
  CartSchema,
  type UpdateCartItemRequest,
  UpdateCartItemRequestSchema,
} from '@cartizen/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import { AppConfig } from '../../config/app-config.js';
import { RateLimit } from '../../infrastructure/rate-limit/rate-limit.decorator.js';
import { OptionalAuth } from '../identity/auth.decorators.js';
import { cartCookieName, setCartCookie } from './cart-cookie.js';
import { type CartOwner, CartService } from './cart.service.js';

const itemId = { schema: CartItemIdParamSchema };

@ApiTags('cart')
@OptionalAuth()
@Controller('cart')
export class CartController {
  constructor(
    private readonly carts: CartService,
    private readonly config: AppConfig,
  ) {}

  /**
   * GET /cart: returns the caller's cart (signed in, or by the anonymous cart
   * cookie) with live prices, stock and totals.
   *
   * @param request - The incoming request, for the session or cart cookie.
   * @returns The cart; empty with a null id when there is none.
   */
  @Get()
  @ApiOperation({
    summary: 'Your cart, with live prices, stock and totals',
    description: 'Works signed in or anonymously (via an HttpOnly cart cookie).',
  })
  @ApiResponse({ status: 200, standardSchema: CartSchema })
  getCart(@Req() request: FastifyRequest): Promise<Cart> {
    return this.carts.getCart(this.ownerOf(request));
  }

  /**
   * POST /cart/items: adds units of a variant to the cart, creating the cart (and,
   * for anonymous visitors, the cart cookie) on first use.
   *
   * @param body - The variant and how many units to add.
   * @param request - The incoming request, for the session or cart cookie.
   * @param reply - The response, to set the cart cookie on.
   * @returns The updated cart.
   */
  @Post('items')
  @HttpCode(200)
  @RateLimit({ name: 'cart-write-ip', by: 'ip', limit: 120, windowSeconds: 60 })
  @ApiOperation({
    summary: 'Add an item',
    description:
      'Adds to any quantity already in the cart. Prices are never taken from the client.',
  })
  @ApiResponse({ status: 200, standardSchema: CartSchema })
  @ApiErrorResponses(400, 403, 404, 409, 429)
  async addItem(
    @Body({ schema: AddCartItemRequestSchema }) body: AddCartItemRequest,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Cart> {
    const { cart, anonymousToken } = await this.carts.addItem(this.ownerOf(request), body);
    const token = anonymousToken ?? (request.auth ? undefined : this.cookieOf(request));
    if (token) setCartCookie(reply, this.config, token);
    return cart;
  }

  /**
   * PATCH /cart/items/:itemId: sets a line's quantity.
   *
   * @param id - The cart line id from the path.
   * @param body - The new quantity.
   * @param request - The incoming request, for the session or cart cookie.
   * @returns The updated cart.
   */
  @Patch('items/:itemId')
  @ApiOperation({ summary: 'Change an item’s quantity' })
  @ApiResponse({ status: 200, standardSchema: CartSchema })
  @ApiErrorResponses(400, 403, 404, 409)
  updateItem(
    @Param('itemId', itemId) id: string,
    @Body({ schema: UpdateCartItemRequestSchema }) body: UpdateCartItemRequest,
    @Req() request: FastifyRequest,
  ): Promise<Cart> {
    return this.carts.updateItem(this.ownerOf(request), id, body.quantity);
  }

  /**
   * DELETE /cart/items/:itemId: removes a line.
   *
   * @param id - The cart line id from the path.
   * @param request - The incoming request, for the session or cart cookie.
   * @returns The updated cart.
   */
  @Delete('items/:itemId')
  @ApiOperation({ summary: 'Remove an item' })
  @ApiResponse({ status: 200, standardSchema: CartSchema })
  @ApiErrorResponses(400, 403, 404)
  removeItem(@Param('itemId', itemId) id: string, @Req() request: FastifyRequest): Promise<Cart> {
    return this.carts.removeItem(this.ownerOf(request), id);
  }

  /**
   * DELETE /cart: empties the cart.
   *
   * @param request - The incoming request, for the session or cart cookie.
   * @returns The empty cart.
   */
  @Delete()
  @ApiOperation({ summary: 'Empty the cart' })
  @ApiResponse({ status: 200, standardSchema: CartSchema })
  @ApiErrorResponses(403)
  clear(@Req() request: FastifyRequest): Promise<Cart> {
    return this.carts.clear(this.ownerOf(request));
  }

  /**
   * Works out whose cart the request is about: the signed-in user, else the
   * anonymous cart cookie.
   *
   * @param request - The incoming request.
   * @returns The cart owner.
   */
  private ownerOf(request: FastifyRequest): CartOwner {
    return request.auth
      ? { userId: request.auth.userId }
      : { anonymousToken: this.cookieOf(request) };
  }

  /**
   * Reads the anonymous cart cookie.
   *
   * @param request - The incoming request.
   * @returns The cart token, if the visitor has one.
   */
  private cookieOf(request: FastifyRequest): string | undefined {
    return request.cookies[cartCookieName(this.config)];
  }
}

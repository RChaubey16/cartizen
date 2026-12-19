import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type LoginRequest,
  LoginRequestSchema,
  type RegisterRequest,
  RegisterRequestSchema,
  type SessionResponse,
  SessionResponseSchema,
} from '@cartizen/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import { AppConfig } from '../../config/app-config.js';
import { RateLimit } from '../../infrastructure/rate-limit/rate-limit.decorator.js';
import { cartCookieName, clearCartCookie } from '../cart/cart-cookie.js';
import { CartService } from '../cart/cart.service.js';
import type { AuthContext } from './auth-context.js';
import { CurrentAuth, Public } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import { clearSessionCookie, setSessionCookie } from './session-cookie.js';

const FIFTEEN_MINUTES = 15 * 60;
const ONE_HOUR = 60 * 60;

/**
 * Collects the client details stored with a new session.
 *
 * @param request - The incoming request.
 * @returns The user agent and the client IP (proxy-aware).
 */
const clientOf = (request: FastifyRequest) => ({
  userAgent: request.headers['user-agent'],
  ipAddress: request.ip,
});

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly carts: CartService,
    private readonly config: AppConfig,
  ) {}

  /**
   * POST /auth/register: creates a customer account and signs it in by setting the
   * session cookie. Any anonymous cart is merged into the new account. Rate-limited
   * per IP. Throws CONFLICT when the email is taken.
   *
   * @param body - The validated email, password and name.
   * @param request - The incoming request, for the session's user agent and IP.
   * @param reply - The response, to set the session cookie on.
   * @returns The new user and the CSRF token for later requests.
   */
  @Public()
  @Post('register')
  @HttpCode(201)
  @RateLimit({ name: 'register-ip', by: 'ip', limit: 10, windowSeconds: ONE_HOUR })
  @ApiOperation({
    summary: 'Create a customer account and sign in',
    description: 'Sets the HttpOnly session cookie. Returns the CSRF token for later requests.',
  })
  @ApiResponse({ status: 201, standardSchema: SessionResponseSchema })
  @ApiErrorResponses(400, 409, 429)
  async register(
    @Body({ schema: RegisterRequestSchema }) body: RegisterRequest,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionResponse> {
    const { user, session } = await this.auth.register(body, clientOf(request));
    setSessionCookie(reply, this.config, session);
    await this.adoptAnonymousCart(user.id, request, reply);
    return { user, csrfToken: session.csrfToken };
  }

  /**
   * POST /auth/login: signs in and sets the session cookie. Rate-limited per IP and
   * per email. Any anonymous cart is merged into the account's cart. Throws
   * UNAUTHORIZED for a wrong email or password.
   *
   * @param body - The validated email and password.
   * @param request - The incoming request, for the session's user agent and IP.
   * @param reply - The response, to set the session cookie on.
   * @returns The user and the CSRF token for later requests.
   */
  @Public()
  @Post('login')
  @HttpCode(200)
  @RateLimit(
    { name: 'login-ip', by: 'ip', limit: 30, windowSeconds: FIFTEEN_MINUTES },
    { name: 'login-email', by: 'email', limit: 10, windowSeconds: FIFTEEN_MINUTES },
  )
  @ApiOperation({
    summary: 'Sign in',
    description: 'Sets the HttpOnly session cookie. Returns the CSRF token for later requests.',
  })
  @ApiResponse({ status: 200, standardSchema: SessionResponseSchema })
  @ApiErrorResponses(400, 401, 429)
  async login(
    @Body({ schema: LoginRequestSchema }) body: LoginRequest,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionResponse> {
    const { user, session } = await this.auth.login(body, clientOf(request));
    setSessionCookie(reply, this.config, session);
    await this.adoptAnonymousCart(user.id, request, reply);
    return { user, csrfToken: session.csrfToken };
  }

  /**
   * POST /auth/logout: ends the current session and clears the cookie.
   *
   * @param auth - The signed-in caller.
   * @param reply - The response, to clear the session cookie on.
   * @returns Resolves once the session is revoked.
   */
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Sign out of the current session' })
  @ApiResponse({ status: 204, description: 'Signed out; the session cookie is cleared' })
  @ApiErrorResponses(401, 403)
  async logout(
    @CurrentAuth() auth: AuthContext,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.auth.logout(auth);
    clearSessionCookie(reply, this.config);
  }

  /**
   * GET /auth/session: returns the signed-in user and the CSRF token, so a client
   * can restore its state after a page reload.
   *
   * @param auth - The signed-in caller.
   * @returns The user and the CSRF token.
   */
  @Get('session')
  @ApiOperation({
    summary: 'Current user and CSRF token',
    description: 'Lets a client restore its state, including the CSRF token, after a reload.',
  })
  @ApiResponse({ status: 200, standardSchema: SessionResponseSchema })
  @ApiErrorResponses(401)
  async session(@CurrentAuth() auth: AuthContext): Promise<SessionResponse> {
    return { user: await this.auth.getUser(auth.userId), csrfToken: auth.csrfToken };
  }

  /**
   * Merges the visitor's anonymous cart (if any) into the signed-in account and
   * drops the cart cookie. A failed merge never fails the sign-in.
   *
   * @param userId - The user who just signed in.
   * @param request - The incoming request, for the cart cookie.
   * @param reply - The response, to clear the cart cookie on.
   * @returns Resolves once the cart is merged.
   */
  private async adoptAnonymousCart(
    userId: string,
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const token = request.cookies[cartCookieName(this.config)];
    if (!token) return;
    await this.carts.mergeAnonymousCart(userId, token);
    clearCartCookie(reply, this.config);
  }
}

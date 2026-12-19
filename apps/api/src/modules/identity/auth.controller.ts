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
import type { AuthContext } from './auth-context.js';
import { CurrentAuth, Public } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import { clearSessionCookie, setSessionCookie } from './session-cookie.js';

const FIFTEEN_MINUTES = 15 * 60;
const ONE_HOUR = 60 * 60;

const clientOf = (request: FastifyRequest) => ({
  userAgent: request.headers['user-agent'],
  ipAddress: request.ip,
});

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfig,
  ) {}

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
    return { user, csrfToken: session.csrfToken };
  }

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
    return { user, csrfToken: session.csrfToken };
  }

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
}

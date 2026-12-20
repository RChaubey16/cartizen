import { All, Controller, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppException } from '../../common/errors/app.exception.js';
import { REQUEST_ID_HEADER } from '../../common/http/request-id.js';
import { AppConfig } from '../../config/app-config.js';
import { RateLimit } from '../../infrastructure/rate-limit/rate-limit.decorator.js';
import { AccessTokenService } from '../identity/access-token.service.js';
import type { AgentContext } from '../identity/agent-context.js';
import { Public } from '../identity/auth.decorators.js';
import { McpServerService } from './mcp-server.service.js';

/** The MCP endpoint. Not part of the REST API, so it is left out of the OpenAPI spec. */
@ApiExcludeController()
@Public()
@Controller('mcp')
export class McpController {
  constructor(
    private readonly mcp: McpServerService,
    private readonly tokens: AccessTokenService,
    private readonly config: AppConfig,
  ) {}

  /**
   * ALL /mcp: the Streamable HTTP endpoint for MCP clients. Only POST does anything; the
   * protocol handler answers other methods with 405. Works anonymously, or for a user
   * with an access token as a Bearer token; session cookies are ignored. Throws
   * UNAUTHORIZED for an invalid token, FORBIDDEN for browser origins
   * that aren't allowed, VALIDATION_FAILED for JSON-RPC batches and RATE_LIMITED when
   * called too often.
   *
   * @param request - The incoming request.
   * @param reply - The response to write to.
   * @returns Resolves once the response is handed to Fastify.
   */
  @All()
  @RateLimit({ name: 'mcp-ip', by: 'ip', limit: 120, windowSeconds: 60 })
  async handle(@Req() request: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    // Stricter than the global check: a same-host Origin is refused too, which is what
    // a DNS-rebinding attack would send.
    const { origin } = request.headers;
    if (origin && !this.config.env.CORS_ORIGINS.includes(origin)) {
      throw AppException.forbidden('Origin not allowed');
    }
    // One batch could hold thousands of calls and count once against the rate limit. The
    // protocol dropped batching in 2025-06-18.
    if (Array.isArray(request.body)) {
      throw AppException.validation([{ message: 'JSON-RPC batches are not supported' }]);
    }
    const agent = await this.authenticate(request, reply);
    await reply.send(await this.mcp.handle(toWebRequest(request), request.body, agent));
  }

  /**
   * Identifies the agent from the Authorization header. A bad token is an error rather
   * than an anonymous call, so the user notices that it expired or was revoked.
   *
   * @param request - The incoming request.
   * @param reply - The response, for the WWW-Authenticate header.
   * @returns The agent, or null when no token was sent.
   */
  private async authenticate(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<AgentContext | null> {
    const { authorization } = request.headers;
    if (authorization === undefined) return null;
    const token = /^Bearer +(\S+)$/i.exec(authorization)?.[1];
    const agent = token ? await this.tokens.resolve(token, request.id) : null;
    if (!agent) {
      void reply.header('www-authenticate', 'Bearer error="invalid_token"');
      throw AppException.unauthorized('The access token is invalid, expired or revoked');
    }
    return agent;
  }
}

/**
 * Builds the web-standard request the MCP SDK expects. The body is passed separately,
 * because Fastify has already parsed it. Credentials are left out, because the caller
 * has already been identified.
 *
 * @param request - The Fastify request.
 * @returns The request with the same method, URL and headers, plus the request id.
 */
function toWebRequest(request: FastifyRequest): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  for (const name of ['cookie', 'authorization', 'content-length']) headers.delete(name);
  headers.set(REQUEST_ID_HEADER, request.id);
  return new Request(new URL(request.url, 'http://mcp.internal'), {
    method: request.method,
    headers,
  });
}

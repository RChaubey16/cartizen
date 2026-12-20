import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  AccessTokenIdParamSchema,
  type AccessTokenListResponse,
  AccessTokenListResponseSchema,
  type CreateAccessTokenRequest,
  CreateAccessTokenRequestSchema,
  type CreatedAccessToken,
  CreatedAccessTokenSchema,
} from '@cartizen/contracts';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import { RateLimit } from '../../infrastructure/rate-limit/rate-limit.decorator.js';
import type { Actor } from '../audit/actor.js';
import { AccessTokenService } from './access-token.service.js';
import { CurrentActor } from './actor.decorator.js';

@ApiTags('agent access')
@Controller('me/access-tokens')
export class AccessTokensController {
  constructor(private readonly tokens: AccessTokenService) {}

  /**
   * GET /me/access-tokens: lists the caller's tokens, without their secrets.
   *
   * @param actor - The signed-in caller.
   * @returns The tokens, newest first.
   */
  @Get()
  @ApiOperation({ summary: 'Your access tokens for AI agents' })
  @ApiResponse({ status: 200, standardSchema: AccessTokenListResponseSchema })
  @ApiErrorResponses(401)
  async list(@CurrentActor() actor: Actor): Promise<AccessTokenListResponse> {
    return { items: await this.tokens.list(actor.userId) };
  }

  /**
   * POST /me/access-tokens: creates a token. This response is the only time the secret is
   * shown.
   *
   * @param actor - The signed-in caller.
   * @param body - The name, scopes and lifetime.
   * @returns The token with its secret.
   */
  @Post()
  @HttpCode(201)
  @RateLimit({ name: 'access-token-ip', by: 'ip', limit: 20, windowSeconds: 3600 })
  @ApiOperation({
    summary: 'Create an access token for an AI agent',
    description: 'The secret is shown once. It works on the MCP endpoint only, not on this API.',
  })
  @ApiResponse({ status: 201, standardSchema: CreatedAccessTokenSchema })
  @ApiErrorResponses(400, 401, 403, 409, 429)
  create(
    @CurrentActor() actor: Actor,
    @Body({ schema: CreateAccessTokenRequestSchema }) body: CreateAccessTokenRequest,
  ): Promise<CreatedAccessToken> {
    return this.tokens.create(actor, body);
  }

  /**
   * DELETE /me/access-tokens/:tokenId: revokes a token at once.
   *
   * @param actor - The signed-in caller.
   * @param tokenId - The token id from the path.
   * @returns Resolves once the token is revoked.
   */
  @Delete(':tokenId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke an access token' })
  @ApiResponse({ status: 204, description: 'Revoked' })
  @ApiErrorResponses(400, 401, 403, 404)
  revoke(
    @CurrentActor() actor: Actor,
    @Param('tokenId', { schema: AccessTokenIdParamSchema }) tokenId: string,
  ): Promise<void> {
    return this.tokens.revoke(actor, tokenId);
  }
}

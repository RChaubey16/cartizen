import { Controller, Get, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { type HealthResponse, HealthResponseSchema } from '@cartizen/contracts';
import type { FastifyReply } from 'fastify';
import { HealthService } from './health.service.js';
import { Public } from '../identity/auth.decorators.js';

/** Served outside the /api/v1 prefix: GET /health/live and GET /health/ready. */
@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness: the process is running' })
  @ApiResponse({ status: 200, standardSchema: HealthResponseSchema })
  live(): HealthResponse {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness: database and Redis are reachable' })
  @ApiResponse({ status: 200, standardSchema: HealthResponseSchema })
  @ApiResponse({ status: 503, standardSchema: HealthResponseSchema })
  async ready(@Res({ passthrough: true }) reply: FastifyReply): Promise<HealthResponse> {
    const result = await this.health.readiness();
    if (result.status !== 'ok') {
      void reply.status(503);
    }
    return result;
  }
}

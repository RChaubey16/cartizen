import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { AgentToolsService } from './agent-tools.service.js';
import { CatalogToolsService } from './catalog-tools.service.js';
import { McpServerService } from './mcp-server.service.js';
import { McpController } from './mcp.controller.js';

@Module({
  imports: [AgentsModule, CatalogModule, IdentityModule],
  controllers: [McpController],
  providers: [AgentToolsService, CatalogToolsService, McpServerService],
})
export class McpModule {}

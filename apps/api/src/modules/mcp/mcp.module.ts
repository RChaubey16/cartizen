import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { CatalogToolsService } from './catalog-tools.service.js';
import { McpServerService } from './mcp-server.service.js';
import { McpController } from './mcp.controller.js';

@Module({
  imports: [CatalogModule],
  controllers: [McpController],
  providers: [CatalogToolsService, McpServerService],
})
export class McpModule {}

import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { InventoryService } from './inventory.service.js';

@Module({
  imports: [AuditModule],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}

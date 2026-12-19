import { Module } from '@nestjs/common';
import { AuditService } from './audit.service.js';

/** Leaf module: anyone may record to it; it imports no domain modules. */
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}

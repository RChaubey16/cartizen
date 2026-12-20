import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { AdminCatalogController } from './admin-catalog.controller.js';
import { AdminOperationsController } from './admin-operations.controller.js';
import { AdminOrdersController } from './admin-orders.controller.js';

/**
 * Admin HTTP interface. Transport only: every rule lives in the owning
 * module's services. All routes require the ADMIN role.
 */
@Module({
  imports: [AuditModule, CatalogModule, InventoryModule, OrdersModule, PaymentsModule],
  controllers: [AdminCatalogController, AdminOperationsController, AdminOrdersController],
})
export class AdminModule {}

import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { CartModule } from '../cart/cart.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { UsersModule } from '../users/users.module.js';
import { CheckoutController } from './checkout.controller.js';
import { CheckoutService } from './checkout.service.js';
import { OrderExpiryService } from './order-expiry.service.js';
import { OrderService } from './order.service.js';
import { OrdersController } from './orders.controller.js';

@Module({
  imports: [AuditModule, CartModule, CatalogModule, InventoryModule, UsersModule],
  controllers: [CheckoutController, OrdersController],
  providers: [CheckoutService, OrderService, OrderExpiryService],
  exports: [CheckoutService, OrderService],
})
export class OrdersModule {}

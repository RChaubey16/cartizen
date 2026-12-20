import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { CartModule } from '../cart/cart.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { AgentCartService } from './agent-cart.service.js';
import { AgentCheckoutService } from './agent-checkout.service.js';
import { AgentCheckoutsController } from './agent-checkouts.controller.js';

@Module({
  imports: [AuditModule, CartModule, OrdersModule],
  controllers: [AgentCheckoutsController],
  providers: [AgentCartService, AgentCheckoutService],
  exports: [AgentCartService, AgentCheckoutService],
})
export class AgentsModule {}

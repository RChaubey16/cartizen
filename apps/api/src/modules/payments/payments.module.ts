import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module.js';
import { AlertService } from '../../infrastructure/alerts/alert.service.js';
import { PAYMENT_PROVIDER } from './payment-provider.js';
import { PaymentReconcileService } from './payment-reconcile.service.js';
import { PaymentRefundService } from './payment-refund.service.js';
import { PaymentService } from './payment.service.js';
import { PaymentsController } from './payments.controller.js';
import { RazorpayProvider } from './razorpay.provider.js';

@Module({
  imports: [OrdersModule],
  controllers: [PaymentsController],
  providers: [
    PaymentService,
    PaymentRefundService,
    PaymentReconcileService,
    AlertService,
    { provide: PAYMENT_PROVIDER, useClass: RazorpayProvider },
  ],
  exports: [PaymentService],
})
export class PaymentsModule {}

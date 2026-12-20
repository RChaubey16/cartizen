import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { CartModule } from '../cart/cart.module.js';
import { AccessTokenService } from './access-token.service.js';
import { AccessTokensController } from './access-tokens.controller.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';
import { SessionService } from './session.service.js';

@Module({
  imports: [AuditModule, CartModule],
  controllers: [AuthController, AccessTokensController],
  providers: [AccessTokenService, AuthService, PasswordService, SessionService],
  exports: [AccessTokenService, AuthService, PasswordService, SessionService],
})
export class IdentityModule {}

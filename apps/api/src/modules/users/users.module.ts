import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { AddressService } from './address.service.js';
import { MeController } from './me.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [IdentityModule],
  controllers: [MeController],
  providers: [UsersService, AddressService],
  exports: [AddressService],
})
export class UsersModule {}

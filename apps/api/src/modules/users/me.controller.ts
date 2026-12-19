import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type Address,
  AddressIdParamSchema,
  type AddressListResponse,
  AddressListResponseSchema,
  AddressSchema,
  type ChangePasswordRequest,
  ChangePasswordRequestSchema,
  type CreateAddressRequest,
  CreateAddressRequestSchema,
  type CurrentUser,
  CurrentUserSchema,
  type UpdateAddressRequest,
  UpdateAddressRequestSchema,
  type UpdateProfileRequest,
  UpdateProfileRequestSchema,
} from '@cartizen/contracts';
import { ApiErrorResponses } from '../../common/openapi/api-error-responses.js';
import type { AuthContext } from '../identity/auth-context.js';
import { CurrentAuth } from '../identity/auth.decorators.js';
import { AuthService } from '../identity/auth.service.js';
import { AddressService } from './address.service.js';
import { UsersService } from './users.service.js';

@ApiTags('me')
@Controller('me')
export class MeController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
    private readonly addresses: AddressService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Your profile' })
  @ApiResponse({ status: 200, standardSchema: CurrentUserSchema })
  @ApiErrorResponses(401)
  getProfile(@CurrentAuth() auth: AuthContext): Promise<CurrentUser> {
    return this.auth.getUser(auth.userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Update your profile' })
  @ApiResponse({ status: 200, standardSchema: CurrentUserSchema })
  @ApiErrorResponses(400, 401, 403)
  updateProfile(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: UpdateProfileRequestSchema }) body: UpdateProfileRequest,
  ): Promise<CurrentUser> {
    return this.users.updateProfile(auth.userId, body);
  }

  @Post('password')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Change your password',
    description: 'Signs out all of your other sessions. This session stays signed in.',
  })
  @ApiResponse({ status: 204, description: 'Password changed' })
  @ApiErrorResponses(400, 401, 403)
  changePassword(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: ChangePasswordRequestSchema }) body: ChangePasswordRequest,
  ): Promise<void> {
    return this.users.changePassword(auth, body);
  }

  @Get('addresses')
  @ApiOperation({ summary: 'Your saved addresses (default first)' })
  @ApiResponse({ status: 200, standardSchema: AddressListResponseSchema })
  @ApiErrorResponses(401)
  async listAddresses(@CurrentAuth() auth: AuthContext): Promise<AddressListResponse> {
    return { items: await this.addresses.list(auth.userId) };
  }

  @Post('addresses')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Add an address',
    description: 'Your first address becomes the default.',
  })
  @ApiResponse({ status: 201, standardSchema: AddressSchema })
  @ApiErrorResponses(400, 401, 403, 409)
  createAddress(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: CreateAddressRequestSchema }) body: CreateAddressRequest,
  ): Promise<Address> {
    return this.addresses.create(auth.userId, body);
  }

  @Get('addresses/:addressId')
  @ApiOperation({ summary: 'One of your addresses' })
  @ApiResponse({ status: 200, standardSchema: AddressSchema })
  @ApiErrorResponses(400, 401, 404)
  getAddress(
    @CurrentAuth() auth: AuthContext,
    @Param('addressId', { schema: AddressIdParamSchema }) addressId: string,
  ): Promise<Address> {
    return this.addresses.get(auth.userId, addressId);
  }

  @Patch('addresses/:addressId')
  @ApiOperation({
    summary: 'Update an address',
    description: 'Send isDefault: true to make it the default.',
  })
  @ApiResponse({ status: 200, standardSchema: AddressSchema })
  @ApiErrorResponses(400, 401, 403, 404)
  updateAddress(
    @CurrentAuth() auth: AuthContext,
    @Param('addressId', { schema: AddressIdParamSchema }) addressId: string,
    @Body({ schema: UpdateAddressRequestSchema }) body: UpdateAddressRequest,
  ): Promise<Address> {
    return this.addresses.update(auth.userId, addressId, body);
  }

  @Delete('addresses/:addressId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an address' })
  @ApiResponse({ status: 204, description: 'Deleted' })
  @ApiErrorResponses(400, 401, 403, 404)
  deleteAddress(
    @CurrentAuth() auth: AuthContext,
    @Param('addressId', { schema: AddressIdParamSchema }) addressId: string,
  ): Promise<void> {
    return this.addresses.delete(auth.userId, addressId);
  }
}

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

  /**
   * GET /me: returns the signed-in user's profile.
   *
   * @param auth - The signed-in caller.
   * @returns The user's profile.
   */
  @Get()
  @ApiOperation({ summary: 'Your profile' })
  @ApiResponse({ status: 200, standardSchema: CurrentUserSchema })
  @ApiErrorResponses(401)
  getProfile(@CurrentAuth() auth: AuthContext): Promise<CurrentUser> {
    return this.auth.getUser(auth.userId);
  }

  /**
   * PATCH /me: updates the signed-in user's profile (name only).
   *
   * @param auth - The signed-in caller.
   * @param body - The validated fields to change.
   * @returns The updated profile.
   */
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

  /**
   * POST /me/password: changes the password and signs out every other session.
   * Throws UNAUTHORIZED when the current password is wrong.
   *
   * @param auth - The signed-in caller.
   * @param body - The current and new passwords.
   * @returns Resolves once the password is changed.
   */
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

  /**
   * GET /me/addresses: lists the caller's saved addresses, default first.
   *
   * @param auth - The signed-in caller.
   * @returns The caller's addresses.
   */
  @Get('addresses')
  @ApiOperation({ summary: 'Your saved addresses (default first)' })
  @ApiResponse({ status: 200, standardSchema: AddressListResponseSchema })
  @ApiErrorResponses(401)
  async listAddresses(@CurrentAuth() auth: AuthContext): Promise<AddressListResponse> {
    return { items: await this.addresses.list(auth.userId) };
  }

  /**
   * POST /me/addresses: saves a new address; the first one becomes the default.
   * Throws CONFLICT at the per-user limit.
   *
   * @param auth - The signed-in caller.
   * @param body - The validated address.
   * @returns The new address.
   */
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

  /**
   * GET /me/addresses/:addressId: returns one of the caller's addresses. Throws
   * NOT_FOUND for addresses the caller doesn't own.
   *
   * @param auth - The signed-in caller.
   * @param addressId - The address id from the path.
   * @returns The address.
   */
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

  /**
   * PATCH /me/addresses/:addressId: updates an address, or makes it the default.
   * Throws NOT_FOUND for addresses the caller doesn't own.
   *
   * @param auth - The signed-in caller.
   * @param addressId - The address id from the path.
   * @param body - The validated fields to change.
   * @returns The updated address.
   */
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

  /**
   * DELETE /me/addresses/:addressId: deletes an address; if it was the default,
   * another one takes over. Throws NOT_FOUND for addresses the caller doesn't own.
   *
   * @param auth - The signed-in caller.
   * @param addressId - The address id from the path.
   * @returns Resolves once the address is deleted.
   */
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

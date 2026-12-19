import { Injectable } from '@nestjs/common';
import {
  type Address,
  type CreateAddressRequest,
  MAX_ADDRESSES_PER_USER,
  type UpdateAddressRequest,
} from '@cartizen/contracts';
import type { Address as AddressRow, Prisma } from '@cartizen/database';
import { AppException } from '../../common/errors/app.exception.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

/**
 * The user's address book. Every query is scoped by userId, so one user can
 * never read or change another user's addresses: a foreign id is simply NOT_FOUND.
 * A user with addresses always has exactly one default.
 */
@Injectable()
export class AddressService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lists a user's addresses, default first, then newest first.
   *
   * @param userId - The owner.
   * @returns The user's addresses.
   */
  async list(userId: string): Promise<Address[]> {
    const rows = await this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(toAddress);
  }

  /**
   * Fetches one of a user's addresses. Throws NOT_FOUND when it doesn't exist or belongs to someone else.
   *
   * @param userId - The owner.
   * @param addressId - The address id.
   * @param db - The open transaction to read in, when called from one (e.g. checkout).
   * @returns The address.
   */
  async get(
    userId: string,
    addressId: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<Address> {
    return toAddress(await this.findOwned(db, userId, addressId));
  }

  /**
   * Adds an address. The first address becomes the default automatically.
   * Throws CONFLICT when the user already has the maximum number of addresses.
   *
   * @param userId - The owner.
   * @param input - The validated address.
   * @returns The new address.
   */
  async create(userId: string, input: CreateAddressRequest): Promise<Address> {
    const row = await this.prisma.$transaction(async (tx) => {
      // Lock the user's row so concurrent creates can't both pass the limit or both become default.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const count = await tx.address.count({ where: { userId } });
      if (count >= MAX_ADDRESSES_PER_USER) {
        throw AppException.conflict(`You can save at most ${MAX_ADDRESSES_PER_USER} addresses`);
      }
      const isDefault = count === 0 || input.isDefault === true;
      if (isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.address.create({
        data: {
          userId,
          label: input.label ?? null,
          recipientName: input.recipientName,
          phone: input.phone,
          line1: input.line1,
          line2: input.line2 ?? null,
          city: input.city,
          state: input.state,
          postalCode: input.postalCode,
          country: input.country,
          isDefault,
        },
      });
    });
    return toAddress(row);
  }

  /**
   * Updates an address. `isDefault: true` makes it the default; the default
   * can only move by choosing another address. Throws NOT_FOUND for addresses the user doesn't own.
   *
   * @param userId - The owner.
   * @param addressId - The address id.
   * @param input - The validated fields to change.
   * @returns The updated address.
   */
  async update(userId: string, addressId: string, input: UpdateAddressRequest): Promise<Address> {
    const row = await this.prisma.$transaction(async (tx) => {
      await this.findOwned(tx, userId, addressId);
      if (input.isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true, id: { not: addressId } },
          data: { isDefault: false },
        });
      }
      return tx.address.update({ where: { id: addressId }, data: input });
    });
    return toAddress(row);
  }

  /**
   * Deletes an address. When it was the default, the newest remaining address
   * becomes the default. Throws NOT_FOUND for addresses the user doesn't own.
   *
   * @param userId - The owner.
   * @param addressId - The address id.
   * @returns Resolves once the address is deleted.
   */
  async delete(userId: string, addressId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const address = await this.findOwned(tx, userId, addressId);
      await tx.address.delete({ where: { id: addressId } });
      if (address.isDefault) {
        const next = await tx.address.findFirst({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });
        if (next) {
          await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
        }
      }
    });
  }

  /**
   * Loads an address only if it belongs to the user. Throws NOT_FOUND otherwise,
   * so other users' ids are indistinguishable from missing ones.
   *
   * @param db - The client or open transaction to read with.
   * @param userId - The expected owner.
   * @param addressId - The address id.
   * @returns The address row.
   */
  private async findOwned(
    db: Prisma.TransactionClient,
    userId: string,
    addressId: string,
  ): Promise<AddressRow> {
    const address = await db.address.findFirst({ where: { id: addressId, userId } });
    if (!address) {
      throw AppException.notFound('Address not found');
    }
    return address;
  }
}

/**
 * Maps an address row to its public shape, without the owner's user id.
 *
 * @param row - The address row.
 * @returns The address as returned by the API.
 */
function toAddress(row: AddressRow): Address {
  return {
    id: row.id,
    label: row.label,
    recipientName: row.recipientName,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    city: row.city,
    state: row.state,
    postalCode: row.postalCode,
    country: row.country,
    isDefault: row.isDefault,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

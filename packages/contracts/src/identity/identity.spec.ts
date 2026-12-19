import { describe, expect, it } from '@jest/globals';
import { CreateAddressRequestSchema, UpdateAddressRequestSchema } from './address.js';
import { LoginRequestSchema, RegisterRequestSchema, UpdateProfileRequestSchema } from './auth.js';

describe('RegisterRequestSchema', () => {
  it('normalizes email and trims the name', () => {
    expect(
      RegisterRequestSchema.parse({
        email: '  Priya.K@Example.COM ',
        password: 'correct horse battery',
        name: ' Priya ',
      }),
    ).toEqual({ email: 'priya.k@example.com', password: 'correct horse battery', name: 'Priya' });
  });

  it('enforces a minimum password length', () => {
    const result = RegisterRequestSchema.safeParse({
      email: 'a@example.com',
      password: 'short',
      name: 'A',
    });
    expect(result.error?.issues[0]?.path).toEqual(['password']);
  });

  it('rejects invalid emails', () => {
    expect(
      RegisterRequestSchema.safeParse({ email: 'nope', password: 'x'.repeat(12), name: 'A' })
        .success,
    ).toBe(false);
  });
});

describe('LoginRequestSchema', () => {
  it('does not apply the password policy at login', () => {
    expect(LoginRequestSchema.safeParse({ email: 'a@example.com', password: 'x' }).success).toBe(
      true,
    );
  });
});

describe('UpdateProfileRequestSchema', () => {
  it('requires at least one field', () => {
    expect(UpdateProfileRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('address schemas', () => {
  const valid = {
    recipientName: 'Priya K',
    phone: '+91 98765 43210',
    line1: '12 MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560001',
  };

  it('defaults the country to IN and uppercases it', () => {
    expect(CreateAddressRequestSchema.parse(valid).country).toBe('IN');
    expect(CreateAddressRequestSchema.parse({ ...valid, country: 'us' }).country).toBe('US');
  });

  it('rejects invalid phone numbers and postal codes', () => {
    expect(CreateAddressRequestSchema.safeParse({ ...valid, phone: 'call me' }).success).toBe(
      false,
    );
    expect(CreateAddressRequestSchema.safeParse({ ...valid, postalCode: '!' }).success).toBe(false);
  });

  it('only allows setting isDefault to true on update', () => {
    expect(UpdateAddressRequestSchema.safeParse({ isDefault: true }).success).toBe(true);
    expect(UpdateAddressRequestSchema.safeParse({ isDefault: false }).success).toBe(false);
  });
});

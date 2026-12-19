import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { type Algorithm, hash, type Options, verify } from '@node-rs/argon2';

/**
 * Argon2id with OWASP's recommended minimum (19 MiB memory, 2 iterations,
 * parallelism 1). Parameters are stored in each hash, so they can be raised
 * later without breaking existing passwords.
 */
export const ARGON2_OPTIONS: Options = {
  algorithm: 2 as Algorithm, // Algorithm.Argon2id (a const enum, so its value is used directly)
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

@Injectable()
export class PasswordService {
  private dummyHash: Promise<string> | undefined;

  /**
   * Hashes a password with Argon2id.
   *
   * @param password - The plain-text password.
   * @returns The PHC-format hash string, including its parameters and salt.
   */
  async hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS);
  }

  /**
   * Checks a password against a stored hash. Malformed hashes count as a mismatch.
   *
   * @param passwordHash - The stored Argon2 hash.
   * @param password - The plain-text password to check.
   * @returns True when the password matches.
   */
  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  /**
   * Spends the same time as a real verification when the account does not
   * exist, so login timing does not reveal which emails are registered.
   *
   * @param password - The submitted password.
   * @returns Always false.
   */
  async verifyAgainstDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash(randomBytes(32).toString('hex'));
    await this.verify(await this.dummyHash, password);
    return false;
  }
}

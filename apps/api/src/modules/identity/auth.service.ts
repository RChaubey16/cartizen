import { Injectable } from '@nestjs/common';
import type { CurrentUser, LoginRequest, RegisterRequest } from '@cartizen/contracts';
import { Prisma } from '@cartizen/database';
import { AppException } from '../../common/errors/app.exception.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { type AuthContext, toCurrentUser } from './auth-context.js';
import { PasswordService } from './password.service.js';
import { type ClientMetadata, type IssuedSession, SessionService } from './session.service.js';

export type AuthResult = { user: CurrentUser; session: IssuedSession };

const USER_SELECT = { id: true, email: true, name: true, role: true, createdAt: true } as const;

/** Registration, login and logout. Every account created here is a CUSTOMER. */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
  ) {}

  /**
   * Creates a customer account and signs it in. Throws CONFLICT when the email is taken.
   *
   * @param input - Validated email (normalized), password and name.
   * @param client - User agent and IP for the new session.
   * @returns The new user and their session.
   */
  async register(input: RegisterRequest, client: ClientMetadata): Promise<AuthResult> {
    const passwordHash = await this.passwords.hash(input.password);
    let user;
    try {
      user = await this.prisma.user.create({
        data: { email: input.email, name: input.name, passwordHash, role: 'CUSTOMER' },
        select: USER_SELECT,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw AppException.conflict('An account with this email already exists');
      }
      throw error;
    }
    return { user: toCurrentUser(user), session: await this.sessions.create(user.id, client) };
  }

  /**
   * Signs a user in. Unknown emails and wrong passwords give the same error and
   * take the same time. Throws UNAUTHORIZED on failure.
   *
   * @param input - Validated email (normalized) and password.
   * @param client - User agent and IP for the new session.
   * @returns The user and their new session.
   */
  async login(input: LoginRequest, client: ClientMetadata): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { ...USER_SELECT, passwordHash: true },
    });
    const valid = user
      ? await this.passwords.verify(user.passwordHash, input.password)
      : await this.passwords.verifyAgainstDummy(input.password);
    if (!user || !valid) {
      throw AppException.unauthorized('Invalid email or password');
    }
    return { user: toCurrentUser(user), session: await this.sessions.create(user.id, client) };
  }

  /**
   * Ends the caller's current session.
   *
   * @param auth - The authenticated caller.
   * @returns Resolves once the session is revoked.
   */
  async logout(auth: AuthContext): Promise<void> {
    await this.sessions.revoke(auth.tokenHash);
  }

  /**
   * Fetches the signed-in user. Throws UNAUTHORIZED if the account no longer exists.
   *
   * @param userId - The user's id.
   * @returns The user's public details.
   */
  async getUser(userId: string): Promise<CurrentUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: USER_SELECT });
    if (!user) {
      throw AppException.unauthorized();
    }
    return toCurrentUser(user);
  }
}

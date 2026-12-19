import { Injectable } from '@nestjs/common';
import type { ChangePasswordRequest, CurrentUser, UpdateProfileRequest } from '@cartizen/contracts';
import { AppException } from '../../common/errors/app.exception.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { type AuthContext, toCurrentUser } from '../identity/auth-context.js';
import { PasswordService } from '../identity/password.service.js';
import { SessionService } from '../identity/session.service.js';

const USER_SELECT = { id: true, email: true, name: true, role: true, createdAt: true } as const;

/** The signed-in user's own profile and credentials. */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
  ) {}

  /**
   * Updates the caller's profile. Email and role can't be changed here.
   *
   * @param userId - The signed-in user's id.
   * @param input - The validated fields to change.
   * @returns The updated user.
   */
  async updateProfile(userId: string, input: UpdateProfileRequest): Promise<CurrentUser> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { name: input.name },
      select: USER_SELECT,
    });
    // Cached sessions carry the name; drop them so it shows up everywhere at once.
    await this.sessions.forgetCachedSessions(userId);
    return toCurrentUser(user);
  }

  /**
   * Changes the caller's password after checking the current one, then signs
   * out every other session. Throws UNAUTHORIZED when the current password is wrong.
   *
   * @param auth - The authenticated caller; their current session stays signed in.
   * @param input - The current and new passwords.
   * @returns Resolves once the password is changed and other sessions are revoked.
   */
  async changePassword(auth: AuthContext, input: ChangePasswordRequest): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: auth.userId },
      select: { passwordHash: true },
    });
    if (!user || !(await this.passwords.verify(user.passwordHash, input.currentPassword))) {
      throw AppException.unauthorized('Current password is incorrect');
    }
    const passwordHash = await this.passwords.hash(input.newPassword);
    await this.prisma.user.update({ where: { id: auth.userId }, data: { passwordHash } });
    await this.sessions.revokeAllForUser(auth.userId, auth.sessionId);
  }
}

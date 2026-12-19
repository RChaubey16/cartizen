/**
 * Creates the first administrator, or promotes an existing account to ADMIN.
 * This is the only way to get an ADMIN: the API never lets anyone pick a role.
 *
 * The password comes from the environment, never argv, so it stays out of shell
 * history and process listings:
 *
 *   ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PASSWORD='…' pnpm --filter @cartizen/api admin:create
 *
 * In production (after a build): ADMIN_EMAIL=… ADMIN_NAME=… ADMIN_PASSWORD=… node dist/cli/create-admin.js
 *
 * An existing user is promoted and keeps their password unless ADMIN_PASSWORD is set.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { EmailSchema, PasswordSchema, PersonNameSchema } from '@cartizen/contracts';
import { createPrismaClient } from '@cartizen/database';
import { hash } from '@node-rs/argon2';
import { z } from 'zod';
import { ARGON2_OPTIONS } from '../modules/identity/password.service.js';

const InputSchema = z.object({
  DATABASE_URL: z.url(),
  ADMIN_EMAIL: EmailSchema,
  ADMIN_NAME: PersonNameSchema.optional(),
  ADMIN_PASSWORD: PasswordSchema.optional(),
});

/**
 * Creates the admin account, or promotes an existing user to ADMIN (signing them
 * out everywhere), and records the action in the audit log. Throws with a list of
 * invalid variables when the input is wrong.
 *
 * @returns Resolves once the account is saved and the database connection is closed.
 */
async function main(): Promise<void> {
  const rootEnv = resolve(process.cwd(), '../../.env');
  if (process.env.NODE_ENV !== 'production' && existsSync(rootEnv)) {
    process.loadEnvFile(rootEnv);
  }

  const parsed = InputSchema.safeParse(process.env);
  if (!parsed.success) {
    // Report which variables are wrong, never their values.
    for (const issue of parsed.error.issues) {
      console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
    }
    throw new Error('Invalid input; see above.');
  }
  const input = parsed.data;

  const prisma = createPrismaClient({ connectionString: input.DATABASE_URL });
  try {
    const existing = await prisma.user.findUnique({ where: { email: input.ADMIN_EMAIL } });
    const passwordHash = input.ADMIN_PASSWORD
      ? await hash(input.ADMIN_PASSWORD, ARGON2_OPTIONS)
      : undefined;

    if (existing) {
      await prisma.$transaction([
        prisma.user.update({
          where: { id: existing.id },
          data: {
            role: 'ADMIN',
            ...(input.ADMIN_NAME ? { name: input.ADMIN_NAME } : {}),
            ...(passwordHash ? { passwordHash } : {}),
          },
        }),
        // A changed role or password must apply at once: sign the user out everywhere.
        prisma.session.deleteMany({ where: { userId: existing.id } }),
        prisma.auditLog.create({
          data: {
            action: 'user.promote_admin',
            entityType: 'user',
            entityId: existing.id,
            metadata: {
              source: 'cli',
              passwordReset: Boolean(passwordHash),
              previousRole: existing.role,
            },
          },
        }),
      ]);
      console.log(
        `Promoted ${input.ADMIN_EMAIL} to ADMIN${passwordHash ? ' and reset the password' : ''}.`,
      );
      return;
    }

    if (!passwordHash || !input.ADMIN_NAME) {
      throw new Error('ADMIN_NAME and ADMIN_PASSWORD are required to create a new admin.');
    }
    const user = await prisma.user.create({
      data: { email: input.ADMIN_EMAIL, name: input.ADMIN_NAME, passwordHash, role: 'ADMIN' },
    });
    await prisma.auditLog.create({
      data: {
        action: 'user.create_admin',
        entityType: 'user',
        entityId: user.id,
        metadata: { source: 'cli' },
      },
    });
    console.log(`Created admin ${input.ADMIN_EMAIL}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

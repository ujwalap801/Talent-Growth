import { existsSync } from 'node:fs';
import { Prisma, PrismaClient } from '@prisma/client';

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: node scripts/bootstrap-admin.mjs <verified-account-email>');
  process.exit(1);
}
if (existsSync('.env')) process.loadEnvFile('.env');
if (process.env.NODE_ENV === 'production') {
  console.error('This bootstrap command is intended for local development.');
  process.exit(1);
}

const db = new PrismaClient();
try {
  const outcome = await db.$transaction(async tx => {
    const account = await tx.user.findUnique({ where: { email }, select: { id: true, role: true, status: true, emailVerifiedAt: true } });
    if (account?.status !== 'ACTIVE' || !account.emailVerifiedAt) throw new Error('Use an existing active account with verified email.');
    if (account.role === 'SUPER_ADMIN') return 'Super admin already configured for this account.';
    if (await tx.user.count({ where: { role: 'SUPER_ADMIN' } })) throw new Error('A super admin already exists.');
    await tx.user.update({ where: { id: account.id }, data: { role: 'SUPER_ADMIN' } });
    await tx.refreshSession.updateMany({ where: { userId: account.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.adminAudit.create({ data: { actorId: account.id, target: account.id, action: 'LOCAL_SUPER_ADMIN_BOOTSTRAPPED', note: 'Development bootstrap command' } });
    return 'Super admin configured. Sign in again.';
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  console.log(outcome);
} catch (error) {
  console.error(error instanceof Error && !('code' in error) ? error.message : 'Admin bootstrap failed.');
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}


import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { auditLogs, users } from './schema.ts';

async function provisionAdmin() {
  const identifier = process.argv[2]?.trim();
  if (!identifier) {
    console.error('Usage: npm run provision-admin -- <email-or-firebase-uid>');
    process.exit(1);
  }

  const byEmail = await db.select().from(users).where(eq(users.email, identifier));
  const matches =
    byEmail.length > 0
      ? byEmail
      : await db.select().from(users).where(eq(users.uid, identifier));

  if (matches.length === 0) {
    console.error(
      `No user found matching "${identifier}". Have the user sign in once with Google first, then re-run this command.`
    );
    process.exit(1);
  }

  for (const target of matches) {
    await db
      .update(users)
      .set({
        role: 'ADMIN',
        accountStatus: 'Active',
        roleAssignedBy: 'cli:provision-admin',
        roleAssignedAt: new Date(),
      })
      .where(eq(users.uid, target.uid));

    await db.insert(auditLogs).values({
      actorUid: 'system-cli',
      actorEmail: 'cli@nirmaan.local',
      actorRole: 'SYSTEM',
      action: 'PROVISION_ADMIN',
      targetType: 'user',
      targetId: target.uid,
      details: `Provisioned ADMIN role for ${target.email} (previous role: ${target.role}).`,
    });

    console.log(`Provisioned ADMIN access for ${target.email} (uid: ${target.uid}).`);
  }
}

provisionAdmin()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Admin provisioning failed:', err);
    process.exit(1);
  });

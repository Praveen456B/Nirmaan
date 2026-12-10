import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminGrants,
  auditLogs,
  beneficiaries,
  lifecycleEvents,
  registry,
  users,
} from './schema.ts';

export type AppRole = 'ADMIN' | 'REGISTRY' | 'BENEFICIARY';
export type AccountStatus = 'Active' | 'Suspended';

export const VALID_ROLES: readonly AppRole[] = ['ADMIN', 'REGISTRY', 'BENEFICIARY'];
export const VALID_ACCOUNT_STATUSES: readonly AccountStatus[] = ['Active', 'Suspended'];

export function normalizeRole(rawRole: string | null | undefined): AppRole {
  if (rawRole === 'ADMIN') return 'ADMIN';
  if (rawRole === 'REGISTRY' || rawRole === 'coordinator') return 'REGISTRY';
  return 'BENEFICIARY';
}

export async function recordAuditLog(entry: {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: string;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUid: entry.actorUid,
      actorEmail: entry.actorEmail,
      actorRole: entry.actorRole,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      details: entry.details || null,
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  name?: string,
  emailVerified = false
) {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        name: name || normalizedEmail.split('@')[0],
        role: 'BENEFICIARY',
        accountStatus: 'Active',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          ...(name ? { name } : {}),
        },
      })
      .returning();

    const userRow = result[0];
    let normalizedRole = normalizeRole(userRow.role);

    if (userRow.role === 'coordinator') {
      await db
        .update(users)
        .set({ role: normalizedRole })
        .where(eq(users.uid, uid));
    }

    // Auto-activate pre-authorized ADMIN grant on verified Firebase sign-in
    if (emailVerified && normalizedRole !== 'ADMIN' && normalizedEmail) {
      const [grantMatch] = await db
        .select()
        .from(adminGrants)
        .where(
          and(
            eq(adminGrants.email, normalizedEmail),
            inArray(adminGrants.status, ['Pending Sign-In', 'Active'])
          )
        );

      if (grantMatch && (!grantMatch.firebaseUid || grantMatch.firebaseUid === uid)) {
        const claimedGrant = await db
          .update(adminGrants)
          .set({
            status: 'Active',
            firebaseUid: uid,
            activatedAt: grantMatch.activatedAt || new Date(),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(adminGrants.id, grantMatch.id),
              inArray(adminGrants.status, ['Pending Sign-In', 'Active'])
            )
          )
          .returning();

        if (claimedGrant[0]) {
          normalizedRole = 'ADMIN';
          await db
            .update(users)
            .set({
              role: 'ADMIN',
              accountStatus: 'Active',
              name: grantMatch.fullName,
              roleAssignedBy: grantMatch.grantedByEmail,
              roleAssignedAt: new Date(),
            })
            .where(eq(users.uid, uid));

          await recordAuditLog({
            actorUid: uid,
            actorEmail: normalizedEmail,
            actorRole: 'ADMIN',
            action: 'AUTO_ACTIVATE_ADMIN_GRANT',
            targetType: 'admin_grant',
            targetId: String(claimedGrant[0].id),
            details: `Verified sign-in (${normalizedEmail}) activated pre-authorized ADMIN access granted by ${grantMatch.grantedByEmail}.`,
          });
        }
      }
    }

    // Auto-activate pre-registered REGISTRY user on verified Firebase sign-in
    if (emailVerified && normalizedRole === 'BENEFICIARY' && normalizedEmail) {
      const [regMatch] = await db
        .select()
        .from(registry)
        .where(
          and(
            eq(registry.email, normalizedEmail),
            eq(registry.status, 'Active'),
            isNull(registry.firebaseUid)
          )
        );

      if (regMatch) {
        const claimedReg = await db
          .update(registry)
          .set({ firebaseUid: uid, updatedAt: new Date() })
          .where(and(eq(registry.id, regMatch.id), isNull(registry.firebaseUid)))
          .returning();

        if (claimedReg[0]) {
          normalizedRole = 'REGISTRY';
          await db
            .update(users)
            .set({
              role: 'REGISTRY',
              name: regMatch.fullName,
              roleAssignedBy: 'registry:pre-provisioned',
              roleAssignedAt: new Date(),
            })
            .where(eq(users.uid, uid));

          await recordAuditLog({
            actorUid: uid,
            actorEmail: normalizedEmail,
            actorRole: 'REGISTRY',
            action: 'AUTO_LINK_REGISTRY_USER',
            targetType: 'registry',
            targetId: String(claimedReg[0].id),
            details: `Verified sign-in (${normalizedEmail}) activated pre-registered Registry member ${claimedReg[0].registryCode}.`,
          });
        }
      }
    }

    let [linkedBeneficiary] = await db
      .select({
        id: beneficiaries.id,
        nirmaanId: beneficiaries.nirmaanId,
        fullName: beneficiaries.fullName,
        currentStage: beneficiaries.currentStage,
        status: beneficiaries.status,
      })
      .from(beneficiaries)
      .where(eq(beneficiaries.firebaseUid, uid));

    // Only auto-link when Firebase confirms email_verified=true AND beneficiary is Approved
    if (
      !linkedBeneficiary &&
      emailVerified &&
      normalizedRole === 'BENEFICIARY' &&
      normalizedEmail
    ) {
      const [approvedMatch] = await db
        .select({
          id: beneficiaries.id,
          nirmaanId: beneficiaries.nirmaanId,
          fullName: beneficiaries.fullName,
          currentStage: beneficiaries.currentStage,
          status: beneficiaries.status,
        })
        .from(beneficiaries)
        .where(
          and(
            eq(beneficiaries.email, normalizedEmail),
            eq(beneficiaries.registrationStatus, 'Approved'),
            isNull(beneficiaries.firebaseUid)
          )
        );

      if (approvedMatch) {
        const claimed = await db
          .update(beneficiaries)
          .set({ firebaseUid: uid, updatedAt: new Date() })
          .where(
            and(
              eq(beneficiaries.id, approvedMatch.id),
              isNull(beneficiaries.firebaseUid)
            )
          )
          .returning({
            id: beneficiaries.id,
            nirmaanId: beneficiaries.nirmaanId,
            fullName: beneficiaries.fullName,
            currentStage: beneficiaries.currentStage,
            status: beneficiaries.status,
          });

        if (claimed[0]) {
          linkedBeneficiary = claimed[0];
          await recordAuditLog({
            actorUid: uid,
            actorEmail: normalizedEmail,
            actorRole: normalizedRole,
            action: 'AUTO_LINK_APPROVED_BENEFICIARY',
            targetType: 'beneficiary',
            targetId: String(claimed[0].id),
            details: `Verified sign-in (${normalizedEmail}) matched Approved beneficiary ${claimed[0].nirmaanId}.`,
          });
        }
      }
    }

    return {
      ...userRow,
      role: normalizedRole,
      accountStatus: (userRow.accountStatus === 'Suspended' ? 'Suspended' : 'Active') as AccountStatus,
      beneficiaryId: linkedBeneficiary?.id ?? null,
      linkedBeneficiary: linkedBeneficiary ?? null,
    };
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function listUsersWithAssociations() {
  const userRows = await db
    .select()
    .from(users)
    .orderBy(desc(users.createdAt), desc(users.id));

  const linkedRows = await db
    .select({
      id: beneficiaries.id,
      nirmaanId: beneficiaries.nirmaanId,
      fullName: beneficiaries.fullName,
      district: beneficiaries.district,
      currentStage: beneficiaries.currentStage,
      status: beneficiaries.status,
      firebaseUid: beneficiaries.firebaseUid,
    })
    .from(beneficiaries);

  const byUid = new Map<string, (typeof linkedRows)[number]>();
  const unlinkedBeneficiaries: Array<{
    id: number;
    nirmaanId: string;
    fullName: string;
    district: string;
    currentStage: string;
    status: string;
  }> = [];

  for (const b of linkedRows) {
    if (b.firebaseUid) {
      byUid.set(b.firebaseUid, b);
    } else {
      unlinkedBeneficiaries.push({
        id: b.id,
        nirmaanId: b.nirmaanId,
        fullName: b.fullName,
        district: b.district,
        currentStage: b.currentStage,
        status: b.status,
      });
    }
  }

  return {
    users: userRows.map((u) => {
      const linked = byUid.get(u.uid);
      return {
        id: u.id,
        uid: u.uid,
        email: u.email,
        name: u.name,
        role: normalizeRole(u.role),
        accountStatus: u.accountStatus === 'Suspended' ? 'Suspended' : 'Active',
        roleAssignedBy: u.roleAssignedBy,
        roleAssignedAt: u.roleAssignedAt,
        createdAt: u.createdAt,
        linkedBeneficiary: linked
          ? {
              id: linked.id,
              nirmaanId: linked.nirmaanId,
              fullName: linked.fullName,
              district: linked.district,
              currentStage: linked.currentStage,
              status: linked.status,
            }
          : null,
      };
    }),
    unlinkedBeneficiaries,
  };
}

export async function updateUserRoleAndStatus(
  targetUid: string,
  input: {
    role: AppRole;
    accountStatus?: AccountStatus;
    actorUid: string;
    actorEmail: string;
    actorRole: string;
  }
) {
  const [targetUser] = await db
    .select()
    .from(users)
    .where(eq(users.uid, targetUid));

  if (!targetUser) {
    throw new Error('User account not found.');
  }

  const nextStatus: AccountStatus =
    input.accountStatus ||
    (targetUser.accountStatus === 'Suspended' ? 'Suspended' : 'Active');

  const currentRole = normalizeRole(targetUser.role);
  if (
    currentRole === 'ADMIN' &&
    (input.role !== 'ADMIN' || nextStatus !== 'Active')
  ) {
    const [{ activeAdmins }] = await db
      .select({ activeAdmins: sql<number>`count(*)::int` })
      .from(users)
      .where(sql`${users.role} = 'ADMIN' AND ${users.accountStatus} = 'Active'`);

    if (activeAdmins <= 1) {
      throw new Error('Cannot remove or suspend the last active ADMIN account.');
    }
  }

  const [updated] = await db
    .update(users)
    .set({
      role: input.role,
      accountStatus: nextStatus,
      roleAssignedBy: input.actorEmail,
      roleAssignedAt: new Date(),
    })
    .where(eq(users.uid, targetUid))
    .returning();

  await recordAuditLog({
    actorUid: input.actorUid,
    actorEmail: input.actorEmail,
    actorRole: input.actorRole,
    action: 'UPDATE_USER_ROLE',
    targetType: 'user',
    targetId: targetUid,
    details: `Updated ${targetUser.email} role: ${currentRole} -> ${input.role}, status: ${nextStatus}.`,
  });

  return {
    ...updated,
    role: normalizeRole(updated.role),
  };
}

export async function linkBeneficiaryToUser(
  beneficiaryId: number,
  targetUid: string | null,
  actor: { uid: string; email: string; name: string; role: string }
) {
  const [person] = await db
    .select()
    .from(beneficiaries)
    .where(eq(beneficiaries.id, beneficiaryId));

  if (!person) {
    throw new Error('Beneficiary record not found.');
  }

  const today = new Date().toISOString().slice(0, 10);

  if (targetUid === null) {
    if (!person.firebaseUid) {
      return person;
    }
    const previousUid = person.firebaseUid;
    const [updated] = await db
      .update(beneficiaries)
      .set({ firebaseUid: null, updatedAt: new Date() })
      .where(eq(beneficiaries.id, beneficiaryId))
      .returning();

    await db.insert(lifecycleEvents).values({
      beneficiaryId,
      programId: null,
      eventType: 'Account Unlinked',
      title: 'Beneficiary Portal Account Unlinked',
      notes: `Unlinked Firebase UID ${previousUid} by ${actor.email}.`,
      eventDate: today,
      recordedBy: actor.name || actor.email,
    });

    await recordAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UNLINK_BENEFICIARY_ACCOUNT',
      targetType: 'beneficiary',
      targetId: String(beneficiaryId),
      details: `Unlinked Firebase UID ${previousUid} from ${person.nirmaanId} (${person.fullName}).`,
    });

    return updated;
  }

  const [targetUser] = await db
    .select()
    .from(users)
    .where(eq(users.uid, targetUid));

  if (!targetUser) {
    throw new Error('Target Firebase user account does not exist.');
  }

  if (person.firebaseUid && person.firebaseUid !== targetUid) {
    throw new Error(
      'This beneficiary record is already linked to a different login account. Unlink it first.'
    );
  }

  const [existingForUser] = await db
    .select()
    .from(beneficiaries)
    .where(eq(beneficiaries.firebaseUid, targetUid));

  if (existingForUser && existingForUser.id !== beneficiaryId) {
    throw new Error(
      `This user account is already linked to ${existingForUser.nirmaanId} (${existingForUser.fullName}).`
    );
  }

  const [updated] = await db
    .update(beneficiaries)
    .set({ firebaseUid: targetUid, updatedAt: new Date() })
    .where(eq(beneficiaries.id, beneficiaryId))
    .returning();

  await db.insert(lifecycleEvents).values({
    beneficiaryId,
    programId: null,
    eventType: 'Account Linked',
    title: 'Beneficiary Portal Account Linked',
    notes: `Linked to ${targetUser.email} by ${actor.email}.`,
    eventDate: today,
    recordedBy: actor.name || actor.email,
  });

  await recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'LINK_BENEFICIARY_ACCOUNT',
    targetType: 'beneficiary',
    targetId: String(beneficiaryId),
    details: `Linked ${person.nirmaanId} (${person.fullName}) to user ${targetUser.email} (${targetUid}).`,
  });

  return updated;
}

export async function listAuditLogs(limit = 50) {
  return db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(Math.min(200, Math.max(1, limit)));
}

export async function listRegistryUsers() {
  return db
    .select()
    .from(registry)
    .orderBy(desc(registry.createdAt), desc(registry.id));
}

export async function createRegistryUser(
  input: {
    fullName: string;
    email: string;
    phone?: string;
    district: string;
    state: string;
    centerName: string;
    designation?: string;
  },
  actor: { uid: string; email: string; role: string }
) {
  const normalizedEmail = input.email.trim().toLowerCase();

  const [existingReg] = await db
    .select({ id: registry.id })
    .from(registry)
    .where(eq(registry.email, normalizedEmail));

  if (existingReg) {
    throw new Error('A registry member with this email already exists.');
  }

  const [existingUser] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail));

  if (existingUser && normalizeRole(existingUser.role) === 'ADMIN') {
    throw new Error('This email already belongs to an ADMIN account.');
  }

  const [{ maxId }] = await db
    .select({ maxId: sql<number>`coalesce(max(${registry.id}), 0)::int` })
    .from(registry);

  const registryCode = `REG-${new Date().getFullYear()}-${String(maxId + 1).padStart(4, '0')}`;

  const [created] = await db
    .insert(registry)
    .values({
      registryCode,
      fullName: input.fullName.trim(),
      email: normalizedEmail,
      phone: input.phone?.trim() || null,
      district: input.district.trim(),
      state: input.state.trim(),
      centerName: input.centerName.trim(),
      designation: input.designation?.trim() || null,
      status: 'Active',
      firebaseUid: existingUser ? existingUser.uid : null,
      createdByUid: actor.uid,
    })
    .returning();

  if (existingUser) {
    await db
      .update(users)
      .set({
        role: 'REGISTRY',
        name: input.fullName.trim(),
        accountStatus: 'Active',
        roleAssignedBy: actor.email,
        roleAssignedAt: new Date(),
      })
      .where(eq(users.uid, existingUser.uid));
  }

  await recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'CREATE_REGISTRY_USER',
    targetType: 'registry',
    targetId: String(created.id),
    details: `Added Registry member ${created.registryCode} (${created.fullName}, ${created.email}) for ${created.district}, ${created.state}.`,
  });

  return created;
}

export async function updateRegistryUserStatus(
  registryId: number,
  status: AccountStatus,
  actor: { uid: string; email: string; role: string }
) {
  const [existing] = await db
    .select()
    .from(registry)
    .where(eq(registry.id, registryId));

  if (!existing) {
    throw new Error('Registry member not found.');
  }

  const [updated] = await db
    .update(registry)
    .set({ status, updatedAt: new Date() })
    .where(eq(registry.id, registryId))
    .returning();

  if (existing.firebaseUid) {
    await db
      .update(users)
      .set({
        accountStatus: status,
        roleAssignedBy: actor.email,
        roleAssignedAt: new Date(),
      })
      .where(eq(users.uid, existing.firebaseUid));
  }

  await recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'UPDATE_REGISTRY_STATUS',
    targetType: 'registry',
    targetId: String(registryId),
    details: `Updated Registry member ${existing.registryCode} (${existing.email}) status to ${status}.`,
  });

  return updated;
}

export async function listAdminGrants() {
  return db
    .select()
    .from(adminGrants)
    .orderBy(desc(adminGrants.createdAt), desc(adminGrants.id));
}

export async function grantAdminAccess(
  input: {
    fullName: string;
    email: string;
    designation?: string;
  },
  actor: { uid: string; email: string; role: string }
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const designation = input.designation?.trim() || null;

  const [existingUser] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail));

  if (
    existingUser &&
    normalizeRole(existingUser.role) === 'ADMIN' &&
    existingUser.accountStatus === 'Active'
  ) {
    throw new Error('This email already has active ADMIN access.');
  }

  const now = new Date();
  const nextStatus = existingUser ? 'Active' : 'Pending Sign-In';

  const [grantRow] = await db
    .insert(adminGrants)
    .values({
      fullName,
      email: normalizedEmail,
      designation,
      status: nextStatus,
      firebaseUid: existingUser ? existingUser.uid : null,
      grantedByUid: actor.uid,
      grantedByEmail: actor.email,
      activatedAt: existingUser ? now : null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: adminGrants.email,
      set: {
        fullName,
        designation,
        status: nextStatus,
        firebaseUid: existingUser ? existingUser.uid : null,
        grantedByUid: actor.uid,
        grantedByEmail: actor.email,
        activatedAt: existingUser ? now : null,
        updatedAt: now,
      },
    })
    .returning();

  if (existingUser) {
    await db
      .update(users)
      .set({
        role: 'ADMIN',
        accountStatus: 'Active',
        name: fullName,
        roleAssignedBy: actor.email,
        roleAssignedAt: now,
      })
      .where(eq(users.uid, existingUser.uid));
  }

  await recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'GRANT_ADMIN_ACCESS',
    targetType: 'admin_grant',
    targetId: String(grantRow.id),
    details: `Granted ADMIN access to ${fullName} (${normalizedEmail}) [${nextStatus}].`,
  });

  return grantRow;
}

export async function revokeAdminAccess(
  grantId: number,
  actor: { uid: string; email: string; role: string }
) {
  const [existing] = await db
    .select()
    .from(adminGrants)
    .where(eq(adminGrants.id, grantId));

  if (!existing) {
    throw new Error('Admin grant record not found.');
  }

  if (
    existing.email === actor.email.trim().toLowerCase() ||
    (existing.firebaseUid && existing.firebaseUid === actor.uid)
  ) {
    throw new Error('You cannot revoke your own active ADMIN grant.');
  }

  const [linkedUser] = existing.firebaseUid
    ? await db.select().from(users).where(eq(users.uid, existing.firebaseUid))
    : await db.select().from(users).where(eq(users.email, existing.email));

  if (
    linkedUser &&
    normalizeRole(linkedUser.role) === 'ADMIN' &&
    linkedUser.accountStatus === 'Active'
  ) {
    const [{ activeAdmins }] = await db
      .select({ activeAdmins: sql<number>`count(*)::int` })
      .from(users)
      .where(sql`${users.role} = 'ADMIN' AND ${users.accountStatus} = 'Active'`);

    if (activeAdmins <= 1) {
      throw new Error('Cannot revoke the last active ADMIN account.');
    }

    await db
      .update(users)
      .set({
        role: 'BENEFICIARY',
        roleAssignedBy: actor.email,
        roleAssignedAt: new Date(),
      })
      .where(eq(users.uid, linkedUser.uid));
  }

  const [updated] = await db
    .update(adminGrants)
    .set({
      status: 'Revoked',
      updatedAt: new Date(),
    })
    .where(eq(adminGrants.id, grantId))
    .returning();

  await recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'REVOKE_ADMIN_GRANT',
    targetType: 'admin_grant',
    targetId: String(grantId),
    details: `Revoked ADMIN access for ${existing.fullName} (${existing.email}).`,
  });

  return updated;
}

import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  getOrCreateUser,
  type AccountStatus,
  type AppRole,
} from '../db/users.ts';

export interface AuthenticatedProfile {
  uid: string;
  email: string;
  name: string;
  role: AppRole;
  accountStatus: AccountStatus;
  beneficiaryId: number | null;
  linkedBeneficiary: {
    id: number;
    nirmaanId: string;
    fullName: string;
    currentStage: string;
    status: string;
  } | null;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  authUser?: AuthenticatedProfile;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1];
  let decodedToken: DecodedIdToken;
  try {
    decodedToken = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }

  req.user = decodedToken;
  try {
    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email || 'user@nirmaan.org',
      decodedToken.name,
      Boolean(decodedToken.email_verified)
    );

    if (dbUser.accountStatus === 'Suspended') {
      return res.status(403).json({
        error: 'Account suspended. Contact a Nirmaan administrator.',
      });
    }

    req.authUser = {
      uid: dbUser.uid,
      email: dbUser.email,
      name: dbUser.name || decodedToken.name || dbUser.email.split('@')[0],
      role: dbUser.role,
      accountStatus: dbUser.accountStatus,
      beneficiaryId: dbUser.beneficiaryId,
      linkedBeneficiary: dbUser.linkedBeneficiary,
    };

    next();
  } catch (error) {
    console.error('Error syncing authenticated user to database:', error);
    return res.status(500).json({
      error:
        'Database connection or user sync failed. Check PostgreSQL settings in .env and run Drizzle migrations.',
    });
  }
};

export function requireRole(...allowedRoles: AppRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({
        error: `Forbidden: Requires ${allowedRoles.join(' or ')} role.`,
      });
    }
    next();
  };
}

export const requireAdmin = requireRole('ADMIN');
export const requireRegistryOrAdmin = requireRole('ADMIN', 'REGISTRY');
export const requireBeneficiary = requireRole('ADMIN', 'BENEFICIARY');

/**
 * Allows ADMIN and REGISTRY to inspect any beneficiary dossier by :id,
 * while strictly restricting BENEFICIARY users to their own linked beneficiaryId.
 */
export const requireOwnBeneficiaryRecord = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
  }

  if (req.authUser.role === 'ADMIN' || req.authUser.role === 'REGISTRY') {
    return next();
  }

  const requestedId = Number(req.params.id);
  if (
    !req.authUser.beneficiaryId ||
    !Number.isInteger(requestedId) ||
    requestedId !== req.authUser.beneficiaryId
  ) {
    return res.status(403).json({
      error: 'Forbidden: You may only access your own beneficiary record.',
    });
  }

  return next();
};

import type { Request, Response, NextFunction } from 'express';
import { adminAuth, adminDb } from '../lib/firebase-admin.ts';

const BOOTSTRAP_ADMIN_UID = 'vLb30CBb7bMTLsYgBCjZCgBc3c53';
const BOOTSTRAP_ADMIN_EMAIL = 'phamnamub1996@gmail.com';

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
}

export interface AuthRequest extends Request {
  user?: VerifiedAuthUser;
}

export async function verifyBearerToken(
  authHeader: string | undefined,
): Promise<VerifiedAuthUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return null;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: decoded.email_verified === true,
      displayName: typeof decoded.name === 'string' ? decoded.name : undefined,
    };
  } catch (error) {
    console.error('Firebase ID token verification failed:', error);
    return null;
  }
}

export async function isVerifiedAdminUser(user: VerifiedAuthUser): Promise<boolean> {
  if (user.uid === BOOTSTRAP_ADMIN_UID) {
    return true;
  }
  if (user.emailVerified && user.email === BOOTSTRAP_ADMIN_EMAIL) {
    return true;
  }
  const adminDoc = await adminDb.doc(`admins/${user.uid}`).get();
  return adminDoc.exists;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const verified = await verifyBearerToken(req.headers.authorization);
  if (!verified) {
    res.status(401).json({ ok: false, error: 'Unauthorized: Missing or invalid token' });
    return;
  }
  req.user = verified;
  next();
}


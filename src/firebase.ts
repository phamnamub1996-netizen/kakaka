import { initializeApp } from 'firebase/app';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseAppletConfig from '../firebase-applet-config.json';

export const BOOTSTRAP_ADMIN_EMAIL = 'phamnamub1996@gmail.com';
export const BOOTSTRAP_ADMIN_UID = 'vLb30CBb7bMTLsYgBCjZCgBc3c53';
export const USERNAME_AUTH_DOMAIN = 'member.vinclub.app';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || firebaseAppletConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || firebaseAppletConfig.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || firebaseAppletConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseAppletConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || firebaseAppletConfig.appId,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || firebaseAppletConfig.measurementId,
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_DATABASE_ID || firebaseAppletConfig.firestoreDatabaseId,
  oAuthClientId: import.meta.env.VITE_FIREBASE_OAUTH_CLIENT_ID || firebaseAppletConfig.oAuthClientId,
  recaptchaSiteKey:
    import.meta.env.VITE_FIREBASE_RECAPTCHA_SITE_KEY || firebaseAppletConfig.recaptchaSiteKey,
};

const app = initializeApp(firebaseConfig);

function createRealtimeFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createRealtimeFirestore();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export function usernameToFirebaseEmail(username: string): string {
  const normalized = username.trim().toLowerCase();
  if (normalized.includes('@')) return normalized;
  return `${normalized}@${USERNAME_AUTH_DOMAIN}`;
}

export function extractUsernameFromFirebaseEmail(email: string | null | undefined): string {
  const normalized = (email ?? '').trim().toLowerCase();
  const suffix = `@${USERNAME_AUTH_DOMAIN}`;
  if (normalized.endsWith(suffix)) {
    return normalized.slice(0, -suffix.length);
  }
  return normalized;
}

export function isFirebaseMemberSyncEligible(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.emailVerified) return true;
  const email = (user.email ?? '').trim().toLowerCase();
  const isPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  return isPasswordProvider && email.endsWith(`@${USERNAME_AUTH_DOMAIN}`);
}

export async function registerWithFirebaseUsername(
  username: string,
  password: string,
  displayName: string,
): Promise<{ user: User | null; providerDisabled?: boolean; code?: string }> {
  try {
    const email = usernameToFirebaseEmail(username);
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() }).catch(() => {
        // Bỏ qua nếu cập nhật tên hiển thị tạm lỗi mạng
      });
    }
    return { user: cred.user };
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    if (code === 'auth/operation-not-allowed') {
      return { user: null, providerDisabled: true, code };
    }
    return { user: null, code };
  }
}

export async function signInWithFirebaseUsername(
  username: string,
  password: string,
): Promise<{ user: User | null; providerDisabled?: boolean; code?: string }> {
  try {
    const email = usernameToFirebaseEmail(username);
    const cred = await signInWithEmailAndPassword(auth, email, password);
    return { user: cred.user };
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    if (code === 'auth/operation-not-allowed') {
      return { user: null, providerDisabled: true, code };
    }
    return { user: null, code };
  }
}

export async function changeFirebaseUserPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: boolean; code?: string }> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    return { ok: false, code: 'auth/no-current-user' };
  }
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    return { ok: false, code: 'auth/provider-not-password' };
  }
  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
    return { ok: true };
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    return { ok: false, code };
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

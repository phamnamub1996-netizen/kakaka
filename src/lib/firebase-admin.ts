import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const resolvedProjectId =
  (process.env.GOOGLE_CLOUD_PROJECT || '').trim() || firebaseConfig.projectId;
const resolvedDatabaseId =
  (process.env.FIRESTORE_DATABASE_ID || '').trim() || firebaseConfig.firestoreDatabaseId;

const adminApp =
  getApps().length === 0
    ? initializeApp({ projectId: resolvedProjectId })
    : getApps()[0];

export const adminAuth = getAuth(adminApp);
export const adminDb = getFirestore(adminApp, resolvedDatabaseId);


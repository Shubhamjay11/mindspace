import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const firebaseAuth = getAuth(firebaseApp);

// CRITICAL: pass firestoreDatabaseId from firebase-applet-config.json
// Firestore is the only copy of cloud data; its IndexedDB cache keeps the app working offline
// and queues writes until the device is back online.
function createFirestore(): Firestore {
  try {
    return initializeFirestore(
      firebaseApp,
      { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    // Already initialized (hot reload) or no IndexedDB: use the existing/in-memory instance.
    return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
}
export const firestoreDb = createFirestore();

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatCloudErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Cloud sync failed');
  try {
    const parsed = JSON.parse(raw) as FirestoreErrorInfo;
    if (parsed && typeof parsed.error === 'string') {
      if (/quota exceeded/i.test(parsed.error)) {
        return `Cloud Firestore free daily quota exceeded. Try again tomorrow or upgrade your Firebase Spark plan.`;
      }
      if (/permission|insufficient/i.test(parsed.error)) {
        if (parsed.authInfo?.emailVerified === false) {
          return 'Please verify your email address (check your inbox for the verification link), then click "Check Verification" to enable Cloud Sync.';
        }
        return 'Permission denied while syncing with Cloud Firestore. Sign out and sign back in to refresh your session.';
      }
      return parsed.error;
    }
  } catch {
    // non-JSON error
  }
  return raw;
}

async function testConnection() {
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (the client is offline).');
    }
  }
}

void testConnection();

// Headers for calls to our own /api routes, which require a Firebase sign-in.
export async function apiHeaders(): Promise<Record<string, string>> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Sign in to use AI features.');
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` };
}

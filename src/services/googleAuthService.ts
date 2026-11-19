import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { firebaseAuth } from './firebaseClient';

export const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
] as const;

export const SCOPES: string[] = [...GOOGLE_OAUTH_SCOPES];

const auth = firebaseAuth;

function buildGoogleProvider(
  options: { forceConsent?: boolean; scopes?: string[]; loginHint?: string | null } = {}
): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  const targetScopes =
    options.scopes && options.scopes.length > 0 ? options.scopes : SCOPES;
  targetScopes.forEach((scope) => provider.addScope(scope));

  const customParams: Record<string, string> = {
    prompt: options.forceConsent ? 'consent' : 'select_account consent',
  };
  if (options.forceConsent && options.loginHint) {
    customParams.login_hint = options.loginHint;
  }
  provider.setCustomParameters(customParams);
  return provider;
}

let isSigningIn = false;
// Store access token strictly in memory (never in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let cachedHasSheetsPermissions = false;
let cachedHasDrivePermissions = false;
let cachedGrantedScopes: string[] = [];
let currentAuthUser: User | null = auth.currentUser;

type AuthListener = (
  user: User | null,
  accessToken: string | null,
  hasSheetsPermissions: boolean,
  hasDrivePermissions: boolean,
  grantedScopes: string[]
) => void;
const listeners = new Set<AuthListener>();

function notifyListeners() {
  listeners.forEach((listener) =>
    listener(
      currentAuthUser,
      cachedAccessToken,
      cachedHasSheetsPermissions,
      cachedHasDrivePermissions,
      cachedGrantedScopes
    )
  );
}

export function subscribeAuth(listener: AuthListener): () => void {
  listeners.add(listener);
  listener(
    currentAuthUser,
    cachedAccessToken,
    cachedHasSheetsPermissions,
    cachedHasDrivePermissions,
    cachedGrantedScopes
  );
  return () => {
    listeners.delete(listener);
  };
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    currentAuthUser = user;
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        cachedHasSheetsPermissions = false;
        cachedHasDrivePermissions = false;
        cachedGrantedScopes = [];
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      cachedHasSheetsPermissions = false;
      cachedHasDrivePermissions = false;
      cachedGrantedScopes = [];
      onAuthFailure?.();
    }
    notifyListeners();
  });
};

async function inspectTokenScopes(accessToken: string): Promise<{
  hasSheetsPermissions: boolean;
  hasDrivePermissions: boolean;
  grantedScopes: string[];
}> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) {
      return { hasSheetsPermissions: true, hasDrivePermissions: true, grantedScopes: [] };
    }
    const info = (await res.json()) as { scope?: string };
    const granted = (info.scope || '').split(/\s+/).filter(Boolean);
    if (granted.length === 0) {
      return { hasSheetsPermissions: true, hasDrivePermissions: true, grantedScopes: [] };
    }
    const hasSheets = granted.includes('https://www.googleapis.com/auth/spreadsheets');
    const hasDriveFile = granted.includes('https://www.googleapis.com/auth/drive.file');
    return {
      hasSheetsPermissions: hasSheets || hasDriveFile,
      hasDrivePermissions: hasDriveFile,
      grantedScopes: granted,
    };
  } catch {
    return { hasSheetsPermissions: true, hasDrivePermissions: true, grantedScopes: [] };
  }
}

export const googleSignIn = async (
  options: { forceConsent?: boolean; scopes?: string[] } = {}
): Promise<{
  user: User;
  accessToken: string;
  hasSheetsPermissions: boolean;
  hasDrivePermissions: boolean;
  grantedScopes: string[];
}> => {
  try {
    isSigningIn = true;
    const provider = buildGoogleProvider({
      forceConsent: options.forceConsent,
      scopes: options.scopes,
      loginHint: options.forceConsent ? currentAuthUser?.email : null,
    });
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to obtain Google OAuth access token.');
    }
    const { hasSheetsPermissions, hasDrivePermissions, grantedScopes } =
      await inspectTokenScopes(credential.accessToken);
    cachedAccessToken = credential.accessToken;
    cachedHasSheetsPermissions = hasSheetsPermissions;
    cachedHasDrivePermissions = hasDrivePermissions;
    cachedGrantedScopes = grantedScopes;
    currentAuthUser = result.user;
    notifyListeners();
    return {
      user: result.user,
      accessToken: cachedAccessToken,
      hasSheetsPermissions: cachedHasSheetsPermissions,
      hasDrivePermissions: cachedHasDrivePermissions,
      grantedScopes: cachedGrantedScopes,
    };
  } catch (err: any) {
    const code = String(err?.code || '');
    const rawMsg = String(err?.message || '');
    if (code === 'auth/popup-blocked') {
      throw new Error('Sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
    }
    if (code.includes('access_denied') || /access_denied|403/i.test(rawMsg)) {
      throw new Error(
        'Google blocked sign-in (Error 403: access_denied) because this project’s OAuth consent screen in Google Cloud Console is still set to Testing instead of In production. Publish the app in Google Cloud Console to open Google Sign-In to all users, or connect via Apps Script URL.'
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error(
        'Google sign-in popup closed before completing. If you saw "Error 403: access_denied", publish the OAuth consent screen to In production in Google Cloud Console (or connect via Apps Script URL, which works for any Google account).'
      );
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('This preview domain is not authorized in Firebase Auth settings yet.');
    }
    throw err instanceof Error ? err : new Error('Google sign-in failed.');
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const getHasSheetsPermissions = (): boolean => cachedHasSheetsPermissions;

export const clearAccessToken = () => {
  cachedAccessToken = null;
  cachedHasSheetsPermissions = false;
  cachedHasDrivePermissions = false;
  cachedGrantedScopes = [];
  notifyListeners();
};

export const getAuthUser = (): User | null => currentAuthUser;

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  cachedHasSheetsPermissions = false;
  cachedHasDrivePermissions = false;
  cachedGrantedScopes = [];
  currentAuthUser = null;
  await signOut(auth);
  notifyListeners();
};

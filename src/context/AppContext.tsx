import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  AIConversation,
  BrainDump,
  Goal,
  Habit,
  WorkItem,
  Idea,
  MindSpaceDatabase,
  Note,
  Project,
  ProjectLink,
  Review,
  ScreenId,
  Settings,
  Subtask,
  Task,
  ThemeMode,
} from '../types/mindspace';
import { User } from 'firebase/auth';
import {
  GoogleSheetsDataService,
  LocalDemoDataService,
  SheetsSyncError,
  createSeedDatabase,
  replaceLocalDatabase,
} from '../services/dataService';
import {
  GOOGLE_OAUTH_SCOPES,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout as googleLogout,
  subscribeAuth,
} from '../services/googleAuthService';
import {
  createMindSpaceSpreadsheet,
  pullDatabaseFromSpreadsheet,
  pushDatabaseToSpreadsheet,
} from '../services/googleWorkspaceSheetsService';
import {
  pullWorkspaceFromFirestore,
  refreshEmailVerificationStatus,
  resendVerificationEmailForCurrentUser,
  sendPasswordResetForEmail,
  signInWithEmailPassword,
  signUpWithEmailPassword,
} from '../services/cloudSyncService';
import { formatCloudErrorMessage } from '../services/firebaseClient';
import { startCloudStore } from '../services/cloudStore';
import { ToastContainer, ToastItem } from '../components/ui/ToastContainer';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { createId } from '../utils/id';

export interface NavigationOptions {
  taskId?: string;
  noteId?: string;
  ideaId?: string;
  projectId?: string;
  brainDumpId?: string;
  notesIdeasTab?: 'notes' | 'ideas';
  aiOrganiseDumpId?: string;
  aiPrompt?: string;
  conversationId?: string;
  focusSection?: 'cloud-sync' | 'google-sheets' | 'apps-script';
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

interface AppContextValue {
  db: MindSpaceDatabase;
  loading: boolean;
  loadError: string | null;
  syncError: string | null;
  isSyncing: boolean;
  googleUser: User | null;
  hasGoogleToken: boolean;
  hasSheetsPermissions: boolean;
  hasDrivePermissions: boolean;
  grantedGoogleScopes: string[];
  googleAuthLoading: boolean;
  pendingSheetsChanges: number;
  cloudUser: User | null;
  cloudEmailVerified: boolean;
  cloudAuthLoading: boolean;
  cloudAuthError: string | null;
  screen: ScreenId;
  navOptions: NavigationOptions;
  navigateTo: (screen: ScreenId, options?: NavigationOptions) => void;
  clearNavOptions: () => void;
  refreshDB: () => Promise<void>;
  showToast: (message: string, variant?: ToastItem['variant'], onUndo?: () => void) => void;
  askConfirm: (options: ConfirmOptions) => void;
  toggleTheme: () => Promise<void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  syncNowWithSheets: () => Promise<void>;
  pullFromSheets: () => Promise<void>;
  /** basic: name and email only (signup); otherwise also asks for Sheets and Drive access. */
  signInWithGoogleAccount: (options?: { basic?: boolean }) => Promise<User | null>;
  grantSheetsPermissions: () => Promise<boolean>;
  signOutGoogleAccount: () => Promise<void>;
  createAndConnectGoogleSheet: (title?: string) => Promise<void>;
  connectExistingGoogleSheet: (spreadsheetId: string, mode: 'pull' | 'push') => Promise<void>;
  syncNowToGoogleWorkspaceSheet: (silent?: boolean) => Promise<void>;
  pullFromGoogleWorkspaceSheet: () => Promise<void>;
  signUpCloudAccount: (email: string, password: string, displayName: string) => Promise<User | null>;
  signInCloudAccount: (email: string, password: string) => Promise<User | null>;
  sendCloudPasswordReset: (email: string) => Promise<boolean>;
  resendCloudVerification: () => Promise<boolean>;
  checkCloudVerification: () => Promise<boolean>;
  syncNowToCloud: (silent?: boolean) => Promise<void>;
  pullFromCloud: (silent?: boolean) => Promise<boolean>;
  resetDemoData: () => Promise<void>;
  startFreshWorkspace: (settingsPatch?: Partial<Settings>, silentToast?: boolean) => Promise<void>;
  // Tasks & Subtasks
  createTask: (input: Partial<Task> & { title: string }) => Promise<Task>;
  updateTask: (id: string, patch: Partial<Task>, silent?: boolean) => Promise<Task>;
  toggleTaskDone: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  upsertSubtask: (subtask: Partial<Subtask> & { taskId: string; title: string }) => Promise<Subtask>;
  deleteSubtask: (id: string) => Promise<void>;
  // Brain Dumps
  saveBrainDump: (input: Partial<BrainDump> & { content: string }) => Promise<BrainDump>;
  updateBrainDump: (id: string, patch: Partial<BrainDump>) => Promise<BrainDump>;
  deleteBrainDump: (id: string) => Promise<void>;
  // Notes
  createNote: (input: Partial<Note> & { title: string }) => Promise<Note>;
  updateNote: (id: string, patch: Partial<Note>) => Promise<Note>;
  deleteNote: (id: string) => Promise<void>;
  // Ideas
  createIdea: (input: Partial<Idea> & { title: string }) => Promise<Idea>;
  updateIdea: (id: string, patch: Partial<Idea>) => Promise<Idea>;
  deleteIdea: (id: string) => Promise<void>;
  // Projects
  createProject: (input: Partial<Project> & { name: string }) => Promise<Project>;
  updateProject: (id: string, patch: Partial<Project>) => Promise<Project>;
  deleteProject: (id: string) => Promise<void>;
  addProjectLink: (link: Omit<ProjectLink, 'id' | 'createdAt' | 'updatedAt' | 'archived'>) => Promise<ProjectLink>;
  removeProjectLink: (id: string) => Promise<void>;
  // Goals & Habits
  saveGoal: (input: Partial<Goal> & { name: string }) => Promise<Goal>;
  deleteGoal: (id: string) => Promise<void>;
  saveHabit: (input: Partial<Habit> & { name: string }) => Promise<Habit>;
  deleteHabit: (id: string) => Promise<void>;
  toggleHabitCheckin: (id: string, dateKey: string) => Promise<void>;
  // Work log
  saveWorkItems: (inputs: Array<Partial<WorkItem> & { text: string }>) => Promise<WorkItem[]>;
  deleteWorkItem: (id: string) => Promise<void>;
  // Reviews
  saveReview: (input: Partial<Review> & { type: 'daily' | 'weekly'; dateKey: string }) => Promise<Review>;
  // AI Conversations
  saveConversation: (conv: AIConversation) => Promise<AIConversation>;
  deleteConversation: (id: string) => Promise<void>;
  // Search
  globalSearch: (query: string) => Promise<ReturnType<LocalDemoDataService['globalSearch']> extends Promise<infer R> ? R : never>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<MindSpaceDatabase>(() => createSeedDatabase());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState(false);
  const [hasSheetsPermissions, setHasSheetsPermissions] = useState(false);
  const [hasDrivePermissions, setHasDrivePermissions] = useState(false);
  const [grantedGoogleScopes, setGrantedGoogleScopes] = useState<string[]>([]);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  const [pendingSheetsChanges, setPendingSheetsChanges] = useState(0);
  const [cloudEmailVerified, setCloudEmailVerified] = useState(false);
  const [cloudAuthLoading, setCloudAuthLoading] = useState(false);
  const [cloudAuthError, setCloudAuthError] = useState<string | null>(null);

  const [screen, setScreen] = useState<ScreenId>('home');
  const [navOptions, setNavOptions] = useState<NavigationOptions>({});
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const localService = useMemo(() => new LocalDemoDataService(), []);

  const getActiveService = useCallback(
    (currentSettings?: Settings) => {
      const s = currentSettings || db.settings;
      if (s.storageMode === 'sheets' && s.appsScriptUrl.trim().startsWith('https://script.google.com/')) {
        return new GoogleSheetsDataService(s.appsScriptUrl.trim());
      }
      return localService;
    },
    [db.settings, localService]
  );

  const applyThemeClass = useCallback((theme: ThemeMode) => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, []);

  const refreshDB = useCallback(async () => {
    try {
      const loaded = await localService.loadDatabase();
      setDb(loaded);
      applyThemeClass(loaded.settings.theme);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load workspace data');
    } finally {
      setLoading(false);
    }
  }, [applyThemeClass, localService]);

  useEffect(() => {
    refreshDB();
  }, [refreshDB]);

  useEffect(() => {
    const unsubAuth = initAuth();
    const unsubState = subscribeAuth((user, token, sheetsOk, driveOk, scopes) => {
      setGoogleUser(user);
      setCloudEmailVerified(Boolean(user?.emailVerified));
      setHasGoogleToken(Boolean(token));
      setHasSheetsPermissions(Boolean(token) && sheetsOk);
      setHasDrivePermissions(Boolean(token) && driveOk);
      setGrantedGoogleScopes(scopes);
    });
    return () => {
      unsubAuth();
      unsubState();
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastItem['variant'] = 'success', onUndo?: () => void) => {
      const id = createId('toast');
      setToasts((prev) => [...prev.slice(-2), { id, message, variant, onUndo }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, onUndo ? 8000 : 3500);
    },
    []
  );

  const askConfirm = useCallback((options: ConfirmOptions) => {
    setConfirmState(options);
  }, []);

  const navigateTo = useCallback((nextScreen: ScreenId, options: NavigationOptions = {}) => {
    setScreen(nextScreen);
    setNavOptions(options);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearNavOptions = useCallback(() => {
    setNavOptions({});
  }, []);

  const runMutation = useCallback(
    async <T,>(fn: (svc: LocalDemoDataService) => Promise<T>): Promise<T> => {
      const svc = getActiveService();
      try {
        const res = await fn(svc);
        setSyncError(null);
        const latest = await localService.loadDatabase();
        setDb(latest);
        if (latest.settings.storageMode === 'google-oauth') {
          setPendingSheetsChanges((c) => c + 1);
        }
        return res;
      } catch (err) {
        if (err instanceof SheetsSyncError) {
          setSyncError(`Saved locally; Google Sheets sync pending: ${err.message}`);
          const latest = await localService.loadDatabase();
          setDb(latest);
          showToast('Saved locally (Google Sheets sync pending)', 'info');
          return err.localResult as T;
        }
        throw err;
      }
    },
    [getActiveService, localService, showToast]
  );

  const setTheme = useCallback(
    async (theme: ThemeMode) => {
      applyThemeClass(theme);
      await localService.updateSettings({ theme });
      const latest = await localService.loadDatabase();
      setDb(latest);
    },
    [applyThemeClass, localService]
  );

  const toggleTheme = useCallback(async () => {
    const next = db.settings.theme === 'dark' ? 'light' : 'dark';
    await setTheme(next);
  }, [db.settings.theme, setTheme]);

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const updated = await localService.updateSettings(patch);
      if (patch.theme) applyThemeClass(patch.theme);
      const latest = await localService.loadDatabase();
      setDb(latest);
      if (updated.storageMode === 'demo') setSyncError(null);
    },
    [applyThemeClass, localService]
  );

  const syncNowWithSheets = useCallback(async () => {
    const url = db.settings.appsScriptUrl.trim();
    if (!url.startsWith('https://script.google.com/')) {
      throw new Error('Enter a valid Google Apps Script Web App URL first.');
    }
    setIsSyncing(true);
    setSyncError(null);
    try {
      const sheetsSvc = new GoogleSheetsDataService(url);
      const syncedAt = await sheetsSvc.syncSnapshotToSheet(db);
      await localService.updateSettings({ lastSyncedAt: syncedAt, storageMode: 'sheets' });
      const latest = await localService.loadDatabase();
      setDb(latest);
      showToast('Synced all records to Google Sheets', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync with Google Sheets';
      setSyncError(msg);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  }, [db, localService, showToast]);

  const pullFromSheets = useCallback(async () => {
    const url = db.settings.appsScriptUrl.trim();
    if (!url.startsWith('https://script.google.com/')) {
      throw new Error('Enter a valid Google Apps Script Web App URL first.');
    }
    setIsSyncing(true);
    setSyncError(null);
    try {
      const sheetsSvc = new GoogleSheetsDataService(url);
      const loaded = await sheetsSvc.loadFromSheet();
      if (loaded) {
        setDb(loaded);
        applyThemeClass(loaded.settings.theme);
      }
      showToast('Pulled latest records from Google Sheets', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to pull from Google Sheets';
      setSyncError(msg);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  }, [applyThemeClass, db.settings.appsScriptUrl, showToast]);

  const signInWithGoogleAccount = useCallback(async (options: { basic?: boolean } = {}): Promise<User | null> => {
    setGoogleAuthLoading(true);
    try {
      const { user, hasSheetsPermissions: sheetsOk } = await googleSignIn({
        scopes: options.basic ? ['email', 'profile'] : [...GOOGLE_OAUTH_SCOPES],
      });
      setSyncError(null);
      setCloudEmailVerified(Boolean(user.emailVerified));
      if (options.basic) {
        // Signup: the welcome screen carries on from here.
      } else if (sheetsOk) {
        showToast(`Signed in as ${user.email || user.displayName || 'Google user'}`, 'success');
      } else {
        showToast(
          `Signed in as ${user.email || user.displayName || 'Google user'}. Tick Google Sheets & Drive checkboxes when prompted to sync.`,
          'info'
        );
      }
      return user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in cancelled or failed';
      setSyncError(msg);
      showToast(msg, 'error');
      return null;
    } finally {
      setGoogleAuthLoading(false);
    }
  }, [showToast]);

  const grantSheetsPermissions = useCallback(async (): Promise<boolean> => {
    setGoogleAuthLoading(true);
    try {
      const { hasSheetsPermissions: sheetsOk, grantedScopes } = await googleSignIn({
        forceConsent: true,
        scopes: [...GOOGLE_OAUTH_SCOPES],
      });
      if (!sheetsOk) {
        const shortScopes = grantedScopes
          .map((s) => s.replace('https://www.googleapis.com/auth/', ''))
          .join(', ');
        const msg = shortScopes
          ? `Google only returned (${shortScopes}). On Google's consent screen, tick the Google Sheets & Drive checkboxes ("Select all") before clicking Continue — or connect via the Apps Script URL tab.`
          : 'Drive & Sheets checkboxes were unchecked on Google’s screen. Tick "Select all" before clicking Continue, or connect via the Apps Script URL tab.';
        setSyncError(msg);
        showToast(msg, 'error');
        return false;
      }
      setSyncError(null);
      showToast('Google Sheets permissions granted', 'success');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to grant Google Sheets permissions';
      setSyncError(msg);
      showToast(msg, 'error');
      return false;
    } finally {
      setGoogleAuthLoading(false);
    }
  }, [showToast]);

  const signOutGoogleAccount = useCallback(async () => {
    await googleLogout();
    if (db.settings.storageMode === 'google-oauth' || db.settings.storageMode === 'cloud') {
      await localService.updateSettings({ storageMode: 'demo' });
      const latest = await localService.loadDatabase();
      setDb(latest);
    }
    setPendingSheetsChanges(0);
    setCloudEmailVerified(false);
    setCloudAuthError(null);
    setSyncError(null);
    showToast('Signed out of cloud account', 'info');
  }, [db.settings.storageMode, localService, showToast]);

  /** Turn on Cloud mode for this device. Its own records move into the cloud automatically. */
  const syncNowToCloud = useCallback(
    async (silent = false) => {
      if (!googleUser) {
        throw new Error('Sign in to your MindSpace Cloud Account first.');
      }
      if (!googleUser.emailVerified) {
        throw new Error('Verify your email address first before syncing to Cloud Firestore.');
      }
      if ((await localService.loadDatabase()).settings.storageMode !== 'cloud') {
        await localService.updateSettings({ storageMode: 'cloud' });
        setDb(await localService.loadDatabase());
      }
      setSyncError(null);
      if (!silent) showToast('Cloud Sync is on. Changes save to your account on every device.', 'success');
    },
    [googleUser, localService, showToast]
  );

  // Cloud mode: Firestore is the only copy of records. It serves reads from its offline cache,
  // queues writes while offline and pushes every change to all signed-in devices live.
  useEffect(() => {
    if (db.settings.storageMode !== 'cloud' || !googleUser || !cloudEmailVerified) return;
    const stop = startCloudStore(googleUser, {
      onChange: () => {
        localService.loadDatabase().then((latest) => {
          setDb(latest);
          applyThemeClass(latest.settings.theme);
        });
      },
      onError: (err) => setSyncError(formatCloudErrorMessage(err)),
    });
    return () => {
      stop();
      localService.loadDatabase().then(setDb);
    };
  }, [applyThemeClass, cloudEmailVerified, db.settings.storageMode, googleUser, localService]);

  /** Use the workspace saved in the cloud account on this device. Returns false when the account is empty. */
  const pullFromCloud = useCallback(
    async (silent = false): Promise<boolean> => {
      if (!googleUser) {
        throw new Error('Sign in to your MindSpace Cloud Account first.');
      }
      if (!googleUser.emailVerified) {
        throw new Error('Verify your email address first before loading from Cloud Firestore.');
      }
      setIsSyncing(true);
      setSyncError(null);
      try {
        const latestLocal = await localService.loadDatabase();
        if (latestLocal.settings.storageMode === 'cloud') {
          if (!silent) showToast('Already showing your cloud workspace', 'info');
          return true;
        }
        const { hasRemoteData } = await pullWorkspaceFromFirestore(googleUser, latestLocal.settings);
        if (!hasRemoteData) {
          if (!silent) showToast('Your cloud account is empty. Use "Push & Enable Auto-Sync" to start.', 'info');
          return false;
        }
        // The cloud copy replaces whatever this device had (e.g. sample data), as before.
        await localService.clearToEmptyWorkspace({ storageMode: 'cloud', onboardingCompleted: true });
        setDb(await localService.loadDatabase());
        if (!silent) showToast('Loaded your workspace from Cloud Firestore', 'success');
        return true;
      } catch (err) {
        const msg = formatCloudErrorMessage(err);
        setSyncError(msg);
        if (!silent) showToast(msg, 'error');
        throw new Error(msg);
      } finally {
        setIsSyncing(false);
      }
    },
    [googleUser, localService, showToast]
  );

  const signUpCloudAccount = useCallback(
    async (email: string, password: string, displayName: string): Promise<User | null> => {
      setCloudAuthLoading(true);
      setCloudAuthError(null);
      try {
        const { user, verificationSent } = await signUpWithEmailPassword(email, password, displayName);
        setGoogleUser(user);
        setCloudEmailVerified(Boolean(user.emailVerified));
        if (verificationSent) {
          showToast(
            `Account created! We sent a verification link to ${user.email} so you can activate Cloud Sync.`,
            'info'
          );
        } else {
          showToast('Account created. Request a verification email in Settings to activate Cloud Sync.', 'info');
        }
        return user;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sign-up failed';
        setCloudAuthError(msg);
        showToast(msg, 'error');
        return null;
      } finally {
        setCloudAuthLoading(false);
      }
    },
    [showToast]
  );

  const signInCloudAccount = useCallback(
    async (email: string, password: string): Promise<User | null> => {
      setCloudAuthLoading(true);
      setCloudAuthError(null);
      try {
        const user = await signInWithEmailPassword(email, password);
        setGoogleUser(user);
        setCloudEmailVerified(Boolean(user.emailVerified));
        if (user.emailVerified) {
          showToast(`Signed in as ${user.email}`, 'success');
        } else {
          showToast('Signed in! Verify your email address to enable Cloud Firestore sync.', 'info');
        }
        return user;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sign-in failed';
        setCloudAuthError(msg);
        showToast(msg, 'error');
        return null;
      } finally {
        setCloudAuthLoading(false);
      }
    },
    [localService, showToast]
  );

  const sendCloudPasswordReset = useCallback(
    async (email: string): Promise<boolean> => {
      setCloudAuthLoading(true);
      setCloudAuthError(null);
      try {
        await sendPasswordResetForEmail(email);
        showToast(`Password reset email sent to ${email.trim()}`, 'success');
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to send reset email';
        setCloudAuthError(msg);
        showToast(msg, 'error');
        return false;
      } finally {
        setCloudAuthLoading(false);
      }
    },
    [showToast]
  );

  const resendCloudVerification = useCallback(async (): Promise<boolean> => {
    setCloudAuthLoading(true);
    setCloudAuthError(null);
    try {
      await resendVerificationEmailForCurrentUser();
      showToast('Verification email resent. Check your inbox or spam folder.', 'success');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not resend verification email';
      setCloudAuthError(msg);
      showToast(msg, 'error');
      return false;
    } finally {
      setCloudAuthLoading(false);
    }
  }, [showToast]);

  const checkCloudVerification = useCallback(async (): Promise<boolean> => {
    setCloudAuthLoading(true);
    setCloudAuthError(null);
    try {
      const refreshedUser = await refreshEmailVerificationStatus();
      const verified = Boolean(refreshedUser?.emailVerified);
      setGoogleUser(refreshedUser);
      setCloudEmailVerified(verified);
      if (verified && refreshedUser) {
        showToast('Email verified! Cloud Firestore sync is now unlocked.', 'success');
        return true;
      }
      showToast('Email is not verified yet. Open the link in your inbox and try again.', 'info');
      return false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification check failed';
      setCloudAuthError(msg);
      showToast(msg, 'error');
      return false;
    } finally {
      setCloudAuthLoading(false);
    }
  }, [localService, showToast]);

  const createAndConnectGoogleSheet = useCallback(
    async (title?: string) => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        const token = await getAccessToken();
        if (!token) {
          throw new Error('Google sign-in session is missing or expired. Click "Sign in with Google" first.');
        }
        const res = await createMindSpaceSpreadsheet(
          title || 'MindSpace — Personal Productivity OS',
          db
        );
        await localService.updateSettings({
          storageMode: 'google-oauth',
          googleSpreadsheetId: res.metadata.spreadsheetId,
          googleSpreadsheetName: res.metadata.title,
          lastSyncedAt: res.syncedAt ?? db.settings.lastSyncedAt,
        });
        const latest = await localService.loadDatabase();
        setDb(latest);
        if (res.writeError) {
          setPendingSheetsChanges((c) => Math.max(c, 1));
          setSyncError(res.writeError);
          showToast(res.writeError, 'error');
          throw new Error(res.writeError);
        }
        setPendingSheetsChanges(0);
        showToast(`Created & connected "${res.metadata.title}"`, 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to create Google Sheet';
        setSyncError(msg);
        showToast(msg, 'error');
        throw err;
      } finally {
        setIsSyncing(false);
      }
    },
    [db, localService, showToast]
  );

  const connectExistingGoogleSheet = useCallback(
    async (spreadsheetId: string, mode: 'pull' | 'push') => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        const token = await getAccessToken();
        if (!token) {
          throw new Error('Google sign-in session is missing or expired. Click "Sign in with Google" first.');
        }
        if (mode === 'pull') {
          const res = await pullDatabaseFromSpreadsheet(spreadsheetId, db);
          if (res.foundMindSpaceTabs === 0) {
            throw new Error(
              'This spreadsheet does not contain MindSpace tabs yet. Use "Initialize & Push Local Data" to set it up.'
            );
          }
          res.database.settings.onboardingCompleted = true;
          replaceLocalDatabase(res.database);
          setDb(res.database);
          applyThemeClass(res.database.settings.theme);
          setPendingSheetsChanges(0);
          showToast(`Loaded workspace from "${res.metadata.title}"`, 'success');
        } else {
          const { syncedAt, metadata } = await pushDatabaseToSpreadsheet(spreadsheetId, db);
          await localService.updateSettings({
            storageMode: 'google-oauth',
            googleSpreadsheetId: metadata.spreadsheetId,
            googleSpreadsheetName: metadata.title,
            lastSyncedAt: syncedAt,
          });
          const latest = await localService.loadDatabase();
          setDb(latest);
          setPendingSheetsChanges(0);
          showToast(`Connected & synced to "${metadata.title}"`, 'success');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to connect Google Sheet';
        setSyncError(msg);
        showToast(msg, 'error');
        throw err;
      } finally {
        setIsSyncing(false);
      }
    },
    [applyThemeClass, db, localService, showToast]
  );

  const syncNowToGoogleWorkspaceSheet = useCallback(async (silent = false) => {
    const id = db.settings.googleSpreadsheetId?.trim();
    if (!id) throw new Error('No Google Sheet connected yet.');
    setIsSyncing(true);
    setSyncError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Google sign-in session is missing or expired. Click "Sign in with Google" first.');
      }
      const { syncedAt, metadata } = await pushDatabaseToSpreadsheet(id, db);
      await localService.updateSettings({
        storageMode: 'google-oauth',
        googleSpreadsheetId: metadata.spreadsheetId,
        googleSpreadsheetName: metadata.title,
        lastSyncedAt: syncedAt,
      });
      const latest = await localService.loadDatabase();
      setDb(latest);
      setPendingSheetsChanges(0);
      if (!silent) showToast(`Synced to "${metadata.title}"`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync with Google Sheets';
      setSyncError(msg);
      if (!silent) showToast(msg, 'error');
      throw err;
    } finally {
      setIsSyncing(false);
    }
  }, [db, localService, showToast]);

  // Background push to Google Sheets, debounced; on error waits for the next edit (runMutation clears syncError).
  useEffect(() => {
    if (
      db.settings.storageMode !== 'google-oauth' ||
      !hasGoogleToken ||
      !db.settings.googleSpreadsheetId ||
      pendingSheetsChanges === 0 ||
      isSyncing ||
      syncError
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      syncNowToGoogleWorkspaceSheet(true).catch(() => {
        // Error already surfaced via syncError state
      });
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [
    db.settings.storageMode,
    db.settings.googleSpreadsheetId,
    hasGoogleToken,
    isSyncing,
    pendingSheetsChanges,
    syncError,
    syncNowToGoogleWorkspaceSheet,
  ]);

  const pullFromGoogleWorkspaceSheet = useCallback(async () => {
    const id = db.settings.googleSpreadsheetId?.trim();
    if (!id) throw new Error('No Google Sheet connected yet.');
    setIsSyncing(true);
    setSyncError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Google sign-in session is missing or expired. Click "Sign in with Google" first.');
      }
      const res = await pullDatabaseFromSpreadsheet(id, db);
      if (res.foundMindSpaceTabs === 0) {
        throw new Error('Connected spreadsheet has no MindSpace tabs yet. Push your workspace first.');
      }
      res.database.settings.onboardingCompleted = true;
      replaceLocalDatabase(res.database);
      setDb(res.database);
      applyThemeClass(res.database.settings.theme);
      setPendingSheetsChanges(0);
      showToast(`Pulled latest data from "${res.metadata.title}"`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to pull from Google Sheets';
      setSyncError(msg);
      showToast(msg, 'error');
      throw err;
    } finally {
      setIsSyncing(false);
    }
  }, [applyThemeClass, db, showToast]);

  const resetDemoData = useCallback(async () => {
    const reset = await localService.resetDemoData();
    setDb(reset);
    applyThemeClass(reset.settings.theme);
    setPendingSheetsChanges(0);
    showToast('Workspace reset to sample data', 'info');
  }, [applyThemeClass, localService, showToast]);

  const startFreshWorkspace = useCallback(
    async (settingsPatch?: Partial<Settings>, silentToast = false) => {
      const fresh = await localService.clearToEmptyWorkspace(settingsPatch);
      setDb(fresh);
      applyThemeClass(fresh.settings.theme);
      setPendingSheetsChanges(0);
      if (!silentToast) {
        showToast('Started with a clean workspace', 'success');
      }
    },
    [applyThemeClass, localService, showToast]
  );

  const createTask = useCallback(
    async (input: Partial<Task> & { title: string }) => {
      const created = await runMutation((svc) => svc.createTask(input));
      showToast('Task added', 'success');
      return created;
    },
    [runMutation, showToast]
  );

  const updateTask = useCallback(
    async (id: string, patch: Partial<Task>, silent = false) => {
      const updated = await runMutation((svc) => svc.updateTask(id, patch));
      if (!silent) showToast('Task updated', 'success');
      return updated;
    },
    [runMutation, showToast]
  );

  const toggleTaskDone = useCallback(
    async (id: string) => {
      const existing = db.tasks.find((t) => t.id === id);
      if (!existing) return;
      const prevStatus = existing.status;
      const nextStatus = prevStatus === 'Done' ? 'To Do' : 'Done';
      await runMutation((svc) => svc.updateTask(id, { status: nextStatus }));
      showToast(
        nextStatus === 'Done' ? `Completed "${existing.title}"` : `Reopened "${existing.title}"`,
        'success',
        () => {
          runMutation((svc) => svc.updateTask(id, { status: prevStatus }));
        }
      );
    },
    [db.tasks, runMutation, showToast]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const snapshot = db.tasks.find((t) => t.id === id);
      await runMutation((svc) => svc.deleteTask(id));
      showToast('Task deleted', 'info', snapshot ? () => {
        runMutation((svc) => svc.createTask(snapshot));
      } : undefined);
    },
    [db.tasks, runMutation, showToast]
  );

  const upsertSubtask = useCallback(
    (subtask: Partial<Subtask> & { taskId: string; title: string }) =>
      runMutation((svc) => svc.upsertSubtask(subtask)),
    [runMutation]
  );

  const deleteSubtask = useCallback(
    (id: string) => runMutation((svc) => svc.deleteSubtask(id)),
    [runMutation]
  );

  const saveBrainDump = useCallback(
    async (input: Partial<BrainDump> & { content: string }) => {
      const saved = await runMutation((svc) => svc.saveBrainDump(input));
      showToast('Saved', 'success');
      return saved;
    },
    [runMutation, showToast]
  );

  const updateBrainDump = useCallback(
    async (id: string, patch: Partial<BrainDump>) => {
      const updated = await runMutation((svc) => svc.updateBrainDump(id, patch));
      return updated;
    },
    [runMutation]
  );

  const deleteBrainDump = useCallback(
    async (id: string) => {
      const snapshot = db.brainDumps.find((b) => b.id === id);
      await runMutation((svc) => svc.deleteBrainDump(id));
      showToast('Brain dump deleted', 'info', snapshot ? () => {
        runMutation((svc) => svc.saveBrainDump(snapshot));
      } : undefined);
    },
    [db.brainDumps, runMutation, showToast]
  );

  const createNote = useCallback(
    async (input: Partial<Note> & { title: string }) => {
      const created = await runMutation((svc) => svc.createNote(input));
      showToast('Note saved', 'success');
      return created;
    },
    [runMutation, showToast]
  );

  const updateNote = useCallback(
    async (id: string, patch: Partial<Note>) => {
      const updated = await runMutation((svc) => svc.updateNote(id, patch));
      return updated;
    },
    [runMutation]
  );

  const deleteNote = useCallback(
    async (id: string) => {
      const snapshot = db.notes.find((n) => n.id === id);
      await runMutation((svc) => svc.deleteNote(id));
      showToast('Note deleted', 'info', snapshot ? () => {
        runMutation((svc) => svc.createNote(snapshot));
      } : undefined);
    },
    [db.notes, runMutation, showToast]
  );

  const createIdea = useCallback(
    async (input: Partial<Idea> & { title: string }) => {
      const created = await runMutation((svc) => svc.createIdea(input));
      showToast('Idea captured', 'success');
      return created;
    },
    [runMutation, showToast]
  );

  const updateIdea = useCallback(
    async (id: string, patch: Partial<Idea>) => {
      const updated = await runMutation((svc) => svc.updateIdea(id, patch));
      showToast('Idea updated', 'success');
      return updated;
    },
    [runMutation, showToast]
  );

  const deleteIdea = useCallback(
    async (id: string) => {
      const snapshot = db.ideas.find((i) => i.id === id);
      await runMutation((svc) => svc.deleteIdea(id));
      showToast('Idea deleted', 'info', snapshot ? () => {
        runMutation((svc) => svc.createIdea(snapshot));
      } : undefined);
    },
    [db.ideas, runMutation, showToast]
  );

  const createProject = useCallback(
    async (input: Partial<Project> & { name: string }) => {
      const created = await runMutation((svc) => svc.createProject(input));
      showToast('Project created', 'success');
      return created;
    },
    [runMutation, showToast]
  );

  const updateProject = useCallback(
    async (id: string, patch: Partial<Project>) => {
      const updated = await runMutation((svc) => svc.updateProject(id, patch));
      showToast('Project updated', 'success');
      return updated;
    },
    [runMutation, showToast]
  );

  const deleteProject = useCallback(
    async (id: string) => {
      await runMutation((svc) => svc.deleteProject(id));
      showToast('Project deleted', 'info');
    },
    [runMutation, showToast]
  );

  const addProjectLink = useCallback(
    (link: Omit<ProjectLink, 'id' | 'createdAt' | 'updatedAt' | 'archived'>) =>
      runMutation((svc) => svc.addProjectLink(link)),
    [runMutation]
  );

  const removeProjectLink = useCallback(
    (id: string) => runMutation((svc) => svc.removeProjectLink(id)),
    [runMutation]
  );

  const saveGoal = useCallback(
    (input: Partial<Goal> & { name: string }) => runMutation((svc) => svc.saveGoalOrHabit('goals', input)),
    [runMutation]
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      await runMutation((svc) => svc.deleteGoalOrHabit('goals', id));
      showToast('Goal deleted', 'info');
    },
    [runMutation, showToast]
  );

  const saveHabit = useCallback(
    (input: Partial<Habit> & { name: string }) => runMutation((svc) => svc.saveGoalOrHabit('habits', input)),
    [runMutation]
  );

  const deleteHabit = useCallback(
    async (id: string) => {
      await runMutation((svc) => svc.deleteGoalOrHabit('habits', id));
      showToast('Habit deleted', 'info');
    },
    [runMutation, showToast]
  );

  const toggleHabitCheckin = useCallback(
    async (id: string, dateKey: string) => {
      const habit = db.habits.find((h) => h.id === id);
      if (!habit) return;
      const has = habit.checkins.includes(dateKey);
      const checkins = has ? habit.checkins.filter((d) => d !== dateKey) : [...habit.checkins, dateKey].sort();
      await runMutation((svc) => svc.saveGoalOrHabit('habits', { id, name: habit.name, checkins }));
    },
    [db.habits, runMutation]
  );

  const saveWorkItems = useCallback(
    (inputs: Array<Partial<WorkItem> & { text: string }>) => runMutation((svc) => svc.saveWorkItems(inputs)),
    [runMutation]
  );

  const deleteWorkItem = useCallback((id: string) => runMutation((svc) => svc.deleteWorkItem(id)), [runMutation]);

  const saveReview = useCallback(
    async (input: Partial<Review> & { type: 'daily' | 'weekly'; dateKey: string }) => {
      return runMutation((svc) => svc.saveReview(input));
    },
    [runMutation, showToast]
  );

  const saveConversation = useCallback(
    (conv: AIConversation) => runMutation((svc) => svc.saveConversation(conv)),
    [runMutation]
  );

  const deleteConversation = useCallback(
    (id: string) => runMutation((svc) => svc.deleteConversation(id)),
    [runMutation]
  );

  const globalSearch = useCallback(
    (query: string) => localService.globalSearch(query),
    [localService]
  );

  return (
    <AppContext.Provider
      value={{
        db,
        loading,
        loadError,
        syncError,
        isSyncing,
        googleUser,
        hasGoogleToken,
        hasSheetsPermissions,
        hasDrivePermissions,
        grantedGoogleScopes,
        googleAuthLoading,
        pendingSheetsChanges,
        cloudUser: googleUser,
        cloudEmailVerified,
        cloudAuthLoading,
        cloudAuthError,
        screen,
        navOptions,
        navigateTo,
        clearNavOptions,
        refreshDB,
        showToast,
        askConfirm,
        toggleTheme,
        setTheme,
        updateSettings,
        syncNowWithSheets,
        pullFromSheets,
        signInWithGoogleAccount,
        grantSheetsPermissions,
        signOutGoogleAccount,
        createAndConnectGoogleSheet,
        connectExistingGoogleSheet,
        syncNowToGoogleWorkspaceSheet,
        pullFromGoogleWorkspaceSheet,
        signUpCloudAccount,
        signInCloudAccount,
        sendCloudPasswordReset,
        resendCloudVerification,
        checkCloudVerification,
        syncNowToCloud,
        pullFromCloud,
        resetDemoData,
        startFreshWorkspace,
        createTask,
        updateTask,
        toggleTaskDone,
        deleteTask,
        upsertSubtask,
        deleteSubtask,
        saveBrainDump,
        updateBrainDump,
        deleteBrainDump,
        createNote,
        updateNote,
        deleteNote,
        createIdea,
        updateIdea,
        deleteIdea,
        createProject,
        updateProject,
        deleteProject,
        addProjectLink,
        removeProjectLink,
        saveGoal,
        deleteGoal,
        saveHabit,
        deleteHabit,
        toggleHabitCheckin,
        saveWorkItems,
        deleteWorkItem,
        saveReview,
        saveConversation,
        deleteConversation,
        globalSearch,
      }}
    >
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        destructive={confirmState?.destructive}
        loading={confirmLoading}
        onCancel={() => {
          if (!confirmLoading) setConfirmState(null);
        }}
        onConfirm={async () => {
          if (confirmLoading) return;
          const fn = confirmState?.onConfirm;
          setConfirmLoading(true);
          try {
            if (fn) await fn();
          } catch {
            // Caller/context displays inline error & toast
          } finally {
            setConfirmLoading(false);
            setConfirmState(null);
          }
        }}
      />
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  LogOut,
  MailCheck,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sun,
  Trash2,
  UploadCloud,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GOOGLE_APPS_SCRIPT_CODE } from '../../services/appsScriptTemplate';
import { callAppsScript } from '../../services/dataService';
import { checkAIHealth } from '../../services/aiService';
import {
  DriveSpreadsheetFile,
  SpreadsheetMetadata,
  extractSpreadsheetId,
  getSpreadsheetMetadata,
  listUserSpreadsheets,
} from '../../services/googleWorkspaceSheetsService';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { BottomSheet } from '../ui/BottomSheet';
import { GoogleSignInButton } from '../ui/GoogleSignInButton';

export const SettingsScreen: React.FC = () => {
  const {
    db,
    isSyncing,
    syncError,
    googleUser,
    hasGoogleToken,
    hasSheetsPermissions,
    hasDrivePermissions,
    grantedGoogleScopes,
    googleAuthLoading,
    pendingSheetsChanges,
    cloudUser,
    cloudEmailVerified,
    cloudAuthLoading,
    cloudAuthError,
    pendingCloudChanges,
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
    navOptions,
    clearNavOptions,
    resetDemoData,
    startFreshWorkspace,
    askConfirm,
    showToast,
  } = useApp();

  const sheetsSectionRef = useRef<HTMLElement | null>(null);

  const [userName, setUserName] = useState(db.settings.userName);
  const [scriptUrl, setScriptUrl] = useState(db.settings.appsScriptUrl);
  const [testingSheet, setTestingSheet] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [scriptModalOpen, setScriptModalOpen] = useState(false);

  const [storageTab, setStorageTab] = useState<'cloud' | 'apps-script' | 'oauth'>(() =>
    db.settings.storageMode === 'sheets'
      ? 'apps-script'
      : db.settings.storageMode === 'google-oauth'
      ? 'oauth'
      : 'cloud'
  );
  const [cloudMode, setCloudMode] = useState<'signup' | 'signin'>('signin');
  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [cloudFormError, setCloudFormError] = useState<string | null>(null);
  const [newSheetTitle, setNewSheetTitle] = useState('MindSpace — Personal Productivity OS');
  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  const [manualSheetInput, setManualSheetInput] = useState('');
  const [inspectingManual, setInspectingManual] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [inspectedMeta, setInspectedMeta] = useState<SpreadsheetMetadata | null>(null);
  const [connectedMeta, setConnectedMeta] = useState<SpreadsheetMetadata | null>(null);

  const [aiStatus, setAiStatus] = useState<{ geminiConfigured: boolean; model: string } | null>(null);
  const [aiStatusError, setAiStatusError] = useState(false);

  useEffect(() => {
    setUserName(db.settings.userName);
    setScriptUrl(db.settings.appsScriptUrl);
  }, [db.settings.userName, db.settings.appsScriptUrl]);

  useEffect(() => {
    checkAIHealth()
      .then((res) => setAiStatus({ geminiConfigured: res.geminiConfigured, model: res.model }))
      .catch(() => setAiStatusError(true));
  }, []);

  const loadDriveSpreadsheets = useCallback(async () => {
    if (!hasGoogleToken || !hasSheetsPermissions) return;
    setLoadingDrive(true);
    setSheetError(null);
    try {
      const files = await listUserSpreadsheets();
      setDriveFiles(files);
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Unable to list Google Drive spreadsheets');
    } finally {
      setLoadingDrive(false);
    }
  }, [hasGoogleToken, hasSheetsPermissions]);

  useEffect(() => {
    if (
      navOptions.focusSection === 'cloud-sync' ||
      navOptions.focusSection === 'google-sheets' ||
      navOptions.focusSection === 'apps-script'
    ) {
      setStorageTab(
        navOptions.focusSection === 'apps-script'
          ? 'apps-script'
          : navOptions.focusSection === 'google-sheets'
          ? 'oauth'
          : 'cloud'
      );
      setTimeout(() => {
        sheetsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      clearNavOptions();
    }
  }, [clearNavOptions, navOptions.focusSection]);

  useEffect(() => {
    if (hasGoogleToken && hasDrivePermissions && !db.settings.googleSpreadsheetId) {
      loadDriveSpreadsheets();
    }
  }, [db.settings.googleSpreadsheetId, hasGoogleToken, hasDrivePermissions, loadDriveSpreadsheets]);

  useEffect(() => {
    if (hasGoogleToken && hasSheetsPermissions && db.settings.googleSpreadsheetId) {
      getSpreadsheetMetadata(db.settings.googleSpreadsheetId)
        .then((meta) => setConnectedMeta(meta))
        .catch(() => setConnectedMeta(null));
    } else {
      setConnectedMeta(null);
    }
  }, [db.settings.googleSpreadsheetId, hasGoogleToken, hasSheetsPermissions]);

  const workspaceCountsSummary = `${db.tasks.length} tasks, ${db.notes.length} notes, ${db.ideas.length} ideas, ${db.projects.length} projects, and ${db.brainDumps.length} brain dumps`;

  const handleTestSheetsConnection = async () => {
    const clean = scriptUrl.trim();
    if (!clean.startsWith('https://script.google.com/')) {
      setSheetError('URL must start with https://script.google.com/');
      return;
    }
    setTestingSheet(true);
    setSheetError(null);
    setSheetStatus(null);
    try {
      const res = await callAppsScript(clean, { action: 'ping' });
      await updateSettings({ appsScriptUrl: clean, storageMode: 'sheets' });
      setSheetStatus(res.message || 'Connected to Google Sheets Apps Script');
      showToast('Google Sheets connected', 'success');
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setTestingSheet(false);
    }
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported JSON backup', 'success');
  };

  const handleExportTasksCSV = () => {
    const headers = ['id', 'title', 'status', 'priority', 'dueDate', 'projectId', 'tags', 'createdAt'];
    const rows = db.tasks.map((t) =>
      [
        t.id,
        `"${t.title.replace(/"/g, '""')}"`,
        t.status,
        t.priority,
        t.dueDate || '',
        t.projectId || '',
        `"${t.tags.join(';')}"`,
        t.createdAt,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindspace-tasks-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported tasks CSV', 'success');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Profile & Theme */}
      <section className="card p-5 space-y-4">
        <h2 className="font-display text-[18px] font-extrabold">Profile & Appearance</h2>

        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <label className="block text-[13px] font-semibold text-zinc-500 mb-1">Display Name</label>
            <input
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-2xl bg-subtle border border-transparent text-sm"
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              await updateSettings({ userName: userName.trim() || 'Alex' });
              showToast('Name updated', 'success');
            }}
            className="min-h-[44px] px-4 rounded-xl bg-accent text-white text-[13px] font-semibold"
          >
            Save Name
          </button>
        </div>

        <div className="pt-2 border-t border-hairline flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Theme</p>
            <p className="text-[13px] text-zinc-500">Warm and light by day, deep plum at night</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-subtle border border-transparent">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`min-h-[38px] px-3 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 ${
                db.settings.theme === 'light' ? 'bg-white shadow-sm text-zinc-900' : 'text-zinc-500'
              }`}
            >
              <Sun className="w-3.5 h-3.5" /> Light
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`min-h-[38px] px-3 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 ${
                db.settings.theme === 'dark' ? 'bg-surface shadow-sm text-zinc-100' : 'text-zinc-500'
              }`}
            >
              <Moon className="w-3.5 h-3.5" /> Dark
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-hairline flex items-center justify-between gap-3">
          <label htmlFor="day-report-time">
            <span className="block text-sm font-semibold">Day Report time</span>
            <span className="block text-[13px] text-zinc-500">When your end-of-day report is written</span>
          </label>
          <input
            id="day-report-time"
            type="time"
            value={db.settings.dayReportTime || '21:00'}
            onChange={(e) => e.target.value && updateSettings({ dayReportTime: e.target.value })}
            className="min-h-[44px] px-3 rounded-2xl bg-subtle text-[15px] font-semibold text-ink"
          />
        </div>

        <div className="pt-2 border-t border-hairline flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Installable Web App (PWA)</p>
            <p className="text-[13px] text-zinc-500">Install MindSpace on mobile or desktop for offline drafts</p>
          </div>
          <PWAInstallButton />
        </div>
      </section>

      {/* AI Connection Status (Server-Side Proxy) */}
      <section className="card p-5 space-y-2">
        <h2 className="font-display text-[18px] font-extrabold">Gemini AI Proxy Status</h2>
        {aiStatusError ? (
          <p className="text-[13px] text-red-600">Unable to reach server AI health endpoint.</p>
        ) : !aiStatus ? (
          <p className="text-[13px] text-zinc-500">Checking server-side Gemini integration...</p>
        ) : aiStatus.geminiConfigured ? (
          <p className="text-[13px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            Server-side Gemini proxy is active ({aiStatus.model}). API key stays protected on the server.
          </p>
        ) : (
          <p className="text-[13px] text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            GEMINI_API_KEY is not configured in environment secrets yet. Configure it in Settings &gt; Secrets to enable AI features.
          </p>
        )}
      </section>

      {/* Cloud Sync + Google Sheets Integration */}
      <section
        ref={sheetsSectionRef}
        className="card p-5 space-y-4 scroll-mt-20"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[18px] font-extrabold">Cloud Sync &amp; Google Sheets</h2>
            <p className="text-[13px] text-zinc-500 mt-0.5">
              Currently using:{' '}
              <strong className="text-zinc-800 dark:text-zinc-200">
                {db.settings.storageMode === 'cloud'
                  ? `MindSpace Cloud (${cloudUser?.email || 'Firestore Sync'})`
                  : db.settings.storageMode === 'google-oauth'
                  ? `Google Sheets (${db.settings.googleSpreadsheetName || 'Connected'})`
                  : db.settings.storageMode === 'sheets'
                  ? 'Google Sheets (Apps Script)'
                  : 'Local Device Storage (Saved on this device)'}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-subtle border border-transparent">
            <button
              type="button"
              onClick={() => setStorageTab('cloud')}
              className={`min-h-[36px] px-3 rounded-lg text-[13px] font-semibold transition-colors whitespace-nowrap ${
                storageTab === 'cloud'
                  ? 'bg-white dark:bg-surface shadow-sm text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500'
              }`}
            >
              Cloud Account
            </button>
            <button
              type="button"
              onClick={() => setStorageTab('apps-script')}
              className={`min-h-[36px] px-3 rounded-lg text-[13px] font-semibold transition-colors whitespace-nowrap ${
                storageTab === 'apps-script'
                  ? 'bg-white dark:bg-surface shadow-sm text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500'
              }`}
            >
              Apps Script URL
            </button>
            <button
              type="button"
              onClick={() => setStorageTab('oauth')}
              className={`min-h-[36px] px-3 rounded-lg text-[13px] font-semibold transition-colors whitespace-nowrap ${
                storageTab === 'oauth'
                  ? 'bg-white dark:bg-surface shadow-sm text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500'
              }`}
            >
              Google OAuth
            </button>
          </div>
        </div>

        {storageTab === 'cloud' ? (
          <div className="space-y-4">
            {!cloudUser ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setCloudFormError(null);
                  setSheetStatus(null);
                  if (!cloudEmail.trim() || !cloudPassword) {
                    setCloudFormError('Enter your email and password.');
                    return;
                  }
                  if (cloudMode === 'signup') {
                    await signUpCloudAccount(
                      cloudEmail,
                      cloudPassword,
                      db.settings.userName || cloudEmail.split('@')[0]
                    );
                  } else {
                    await signInCloudAccount(cloudEmail, cloudPassword);
                  }
                }}
                className="p-4 rounded-2xl bg-subtle border border-transparent space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <Cloud className="w-4 h-4 text-accent" />
                      {cloudMode === 'signup' ? 'Create a MindSpace Cloud Account' : 'Sign in to MindSpace Cloud'}
                    </p>
                    <p className="text-[13px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Open to all users—sync tasks, notes, ideas, projects, and reviews across devices via Cloud Firestore.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCloudMode((m) => (m === 'signup' ? 'signin' : 'signup'));
                      setCloudFormError(null);
                    }}
                    className="text-[13px] font-semibold text-accent hover:underline whitespace-nowrap"
                  >
                    {cloudMode === 'signup' ? 'Already have an account? Sign in' : 'Need an account? Sign up'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="email"
                    value={cloudEmail}
                    onChange={(e) => setCloudEmail(e.target.value)}
                    placeholder="Email address"
                    autoComplete="email"
                    className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px] min-w-0"
                  />
                  <input
                    type="password"
                    value={cloudPassword}
                    onChange={(e) => setCloudPassword(e.target.value)}
                    placeholder="Password (min 6 characters)"
                    minLength={6}
                    autoComplete={cloudMode === 'signup' ? 'new-password' : 'current-password'}
                    className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px] min-w-0"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={cloudAuthLoading}
                    className="min-h-[40px] px-4 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-[13px] font-bold inline-flex items-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none"
                  >
                    {cloudAuthLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {cloudMode === 'signup' ? 'Create Account & Send Verification' : 'Sign In'}
                  </button>
                  {cloudMode === 'signin' && cloudEmail.trim() && (
                    <button
                      type="button"
                      disabled={cloudAuthLoading}
                      onClick={() => sendCloudPasswordReset(cloudEmail)}
                      className="min-h-[40px] px-3 rounded-2xl border border-hairline text-[13px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-surface"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>

                {(cloudFormError || cloudAuthError) && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex items-start gap-2 text-[13px] text-red-700 dark:text-red-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{cloudFormError || cloudAuthError}</span>
                  </div>
                )}
              </form>
            ) : (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-subtle border border-transparent flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-accent/15 text-accent flex items-center justify-center text-[13px] font-semibold shrink-0">
                      {(cloudUser.displayName || cloudUser.email || 'M')[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {cloudUser.displayName || 'MindSpace Cloud Account'}
                      </p>
                      <p className="text-[13px] text-zinc-500 truncate">{cloudUser.email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => signOutGoogleAccount()}
                    className="min-h-[38px] px-3 rounded-2xl border border-hairline text-[13px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign out
                  </button>
                </div>

                {!cloudEmailVerified ? (
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-3">
                    <div className="flex items-start gap-2.5 text-[13px] text-amber-900 dark:text-amber-200">
                      <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-semibold">Verify your email to activate Cloud Firestore sync</p>
                        <p className="leading-relaxed">
                          Open the verification link sent to <strong>{cloudUser.email}</strong> (check spam/promotions if needed), then tap <strong>I&apos;ve Verified — Check Now</strong>.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={cloudAuthLoading}
                        onClick={() => checkCloudVerification()}
                        className="min-h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <MailCheck className="w-3.5 h-3.5" />
                        I&apos;ve Verified — Check Now
                      </button>
                      <button
                        type="button"
                        disabled={cloudAuthLoading}
                        onClick={() => resendCloudVerification()}
                        className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-surface border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[13px] font-semibold"
                      >
                        Resend Verification Email
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-accent/30 bg-accent-soft/40 dark:bg-accent/10 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[13px] font-semibold text-accent-ink">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>
                          Email verified ·{' '}
                          {db.settings.storageMode === 'cloud'
                            ? 'Cloud Auto-Sync Active'
                            : 'Ready to sync to Cloud Firestore'}
                        </span>
                      </div>
                      {pendingCloudChanges > 0 && (
                        <span className="text-[12px] font-mono-tabular text-zinc-500">
                          {pendingCloudChanges} pending
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => {
                          askConfirm({
                            title: 'Push local workspace to Cloud Firestore?',
                            message: `Back up ${workspaceCountsSummary} to your Cloud Account and turn on automatic Cloud Sync for changes on this device?`,
                            confirmLabel: 'Sync Workspace to Cloud',
                            onConfirm: async () => {
                              try {
                                await syncNowToCloud(false);
                                setSheetStatus('Workspace backed up to Cloud Firestore');
                                setSheetError(null);
                              } catch (err) {
                                setSheetError(err instanceof Error ? err.message : 'Cloud sync failed');
                              }
                            },
                          });
                        }}
                        className="min-h-[42px] px-4 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-45 text-white text-[13px] font-bold inline-flex items-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none"
                      >
                        {isSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                        Push &amp; Enable Auto-Sync
                      </button>

                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => {
                          askConfirm({
                            title: 'Load workspace from Cloud Firestore?',
                            message: 'Replace your current local device data with the workspace saved in your MindSpace Cloud Account?',
                            confirmLabel: 'Load from Cloud',
                            destructive: true,
                            onConfirm: async () => {
                              try {
                                await pullFromCloud(false);
                                setSheetStatus('Loaded workspace from Cloud Firestore');
                                setSheetError(null);
                              } catch (err) {
                                setSheetError(err instanceof Error ? err.message : 'Cloud load failed');
                              }
                            },
                          });
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-surface border border-hairline disabled:opacity-45 text-[13px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} /> Pull from Cloud
                      </button>

                      {db.settings.storageMode === 'cloud' && (
                        <button
                          type="button"
                          onClick={() => updateSettings({ storageMode: 'demo' })}
                          className="min-h-[42px] px-3 rounded-xl text-[13px] text-zinc-500 hover:underline"
                        >
                          Use Local Only
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {syncError && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex items-start gap-2 text-[13px] text-red-700 dark:text-red-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{syncError}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : storageTab === 'oauth' ? (
          <div className="space-y-4">
            {!hasGoogleToken ? (
              <div className="p-4 rounded-2xl bg-subtle border border-transparent space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {db.settings.storageMode === 'google-oauth' && db.settings.googleSpreadsheetName
                      ? `Reconnect Google account to sync "${db.settings.googleSpreadsheetName}"`
                      : 'Connect your Google account'}
                  </p>
                  <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                    Sign in with Google to browse your Drive spreadsheets, create a dedicated MindSpace workbook, and sync your productivity records with confirmation.
                  </p>
                  <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                    Seeing <strong>Error 403: access_denied</strong> on Google Sign-In? Publish the OAuth consent screen to <strong>In production</strong> in Google Cloud Console so every Google user can sign in, or switch to the{' '}
                    <button
                      type="button"
                      onClick={() => setStorageTab('apps-script')}
                      className="text-accent underline font-semibold"
                    >
                      Apps Script URL tab
                    </button>{' '}
                    (works immediately for any Google account with no OAuth verification).
                  </p>
                </div>
                <GoogleSignInButton
                  onClick={() => {
                    setSheetError(null);
                    signInWithGoogleAccount();
                  }}
                  loading={googleAuthLoading}
                />
              </div>
            ) : (
              <div className="space-y-4">
                {/* Connected Account Header */}
                <div className="p-3.5 rounded-2xl bg-subtle border border-transparent flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {googleUser?.photoURL ? (
                      <img
                        src={googleUser.photoURL}
                        alt={googleUser.displayName || 'Google account'}
                        className="w-9 h-9 rounded-full shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-accent/15 text-accent flex items-center justify-center text-[13px] font-semibold shrink-0">
                        {(googleUser?.displayName || googleUser?.email || 'G')[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {googleUser?.displayName || 'Google Account Connected'}
                      </p>
                      <p className="text-[13px] text-zinc-500 truncate">{googleUser?.email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => signOutGoogleAccount()}
                    className="min-h-[38px] px-3 rounded-2xl border border-hairline text-[13px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign out
                  </button>
                </div>

                {!hasSheetsPermissions && (
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                      <div className="space-y-1.5 text-[13px] text-amber-900 dark:text-amber-200">
                        <p className="font-semibold">
                          Google Sheets &amp; Drive access not granted yet
                        </p>
                        <ol className="list-decimal list-inside space-y-0.5 leading-relaxed">
                          <li>Click <strong>Grant Google Sheets &amp; Drive Access</strong> below.</li>
                          <li>If Google says &ldquo;app isn&apos;t verified&rdquo;, click <strong>Continue</strong> (or <strong>Advanced → Go to MindSpace</strong>).</li>
                          <li>On <em>Select what MindSpace can access</em>, checkboxes start unchecked — tick <strong>Select all</strong> (or both Google Sheets and Google Drive), then click <strong>Continue</strong>.</li>
                        </ol>
                        {grantedGoogleScopes.length > 0 && (
                          <p className="text-[12px] opacity-80">
                            Granted so far:{' '}
                            {grantedGoogleScopes
                              .map((s) => s.replace('https://www.googleapis.com/auth/', ''))
                              .join(', ')}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={googleAuthLoading}
                        onClick={async () => {
                          setSheetError(null);
                          await grantSheetsPermissions();
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                      >
                        {googleAuthLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Grant Google Sheets &amp; Drive Access
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSheetError(null);
                          setStorageTab('apps-script');
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-surface border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[13px] font-semibold hover:bg-amber-100/60 dark:hover:bg-amber-900/30"
                      >
                        Or connect via Apps Script URL
                      </button>
                    </div>
                  </div>
                )}

                {(sheetError || syncError) && (
                  <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex flex-col gap-2">
                    <div className="flex items-start gap-2 text-[13px] text-red-700 dark:text-red-300">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{sheetError || syncError}</span>
                    </div>
                    {/permission|scope|expired|sign in|unchecked/i.test(sheetError || syncError || '') && (
                      <div>
                        <button
                          type="button"
                          disabled={googleAuthLoading}
                          onClick={async () => {
                            setSheetError(null);
                            await grantSheetsPermissions();
                          }}
                          className="min-h-[34px] px-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-[13px] font-semibold"
                        >
                          Re-authorize Google Permissions
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Connected Spreadsheet Card */}
                {db.settings.googleSpreadsheetId && (
                  <div className="p-4 rounded-xl border border-accent/30 bg-accent-soft/40 dark:bg-accent/10 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-accent-ink">
                          <FileSpreadsheet className="w-4 h-4 shrink-0" />
                          <span>Linked Google Spreadsheet</span>
                        </div>
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {connectedMeta?.title || db.settings.googleSpreadsheetName || db.settings.googleSpreadsheetId}
                        </p>
                        {connectedMeta && (
                          <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                            {connectedMeta.sheetTitles.length} sheet tab(s): {connectedMeta.sheetTitles.join(', ')}
                          </p>
                        )}
                      </div>

                      <a
                        href={
                          connectedMeta?.spreadsheetUrl ||
                          `https://docs.google.com/spreadsheets/d/${db.settings.googleSpreadsheetId}/edit`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px] font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
                      >
                        Open Sheet <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => {
                          const targetName =
                            connectedMeta?.title ||
                            db.settings.googleSpreadsheetName ||
                            db.settings.googleSpreadsheetId;
                          askConfirm({
                            title: 'Sync local workspace to Google Sheets?',
                            message: `This will update the 11 MindSpace tabs inside "${targetName}" with ${workspaceCountsSummary}. Existing MindSpace rows in that spreadsheet will be replaced.`,
                            confirmLabel: 'Sync to Google Sheet',
                            onConfirm: async () => {
                              try {
                                await syncNowToGoogleWorkspaceSheet();
                                setSheetStatus(`Synced workspace to "${targetName}"`);
                                setSheetError(null);
                              } catch (err) {
                                setSheetError(err instanceof Error ? err.message : 'Sync failed');
                              }
                            },
                          });
                        }}
                        className="min-h-[42px] px-4 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-45 text-white text-[13px] font-bold inline-flex items-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none"
                      >
                        {isSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                        {pendingSheetsChanges > 0
                          ? `Sync Changes (${pendingSheetsChanges}) to Sheet`
                          : 'Push Workspace to Sheet'}
                      </button>

                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => {
                          const targetName =
                            connectedMeta?.title ||
                            db.settings.googleSpreadsheetName ||
                            db.settings.googleSpreadsheetId;
                          askConfirm({
                            title: 'Pull workspace from Google Sheet?',
                            message: `Load data from "${targetName}" and replace your current local browser cache? Any unsynced local changes will be overwritten.`,
                            confirmLabel: 'Pull from Sheet',
                            destructive: true,
                            onConfirm: async () => {
                              try {
                                await pullFromGoogleWorkspaceSheet();
                                setSheetStatus(`Loaded latest workspace from "${targetName}"`);
                                setSheetError(null);
                              } catch (err) {
                                setSheetError(err instanceof Error ? err.message : 'Pull failed');
                              }
                            },
                          });
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-surface border border-hairline disabled:opacity-45 text-[13px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} /> Pull from Sheet
                      </button>

                      {db.settings.storageMode === 'google-oauth' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({
                              storageMode: 'demo',
                              googleSpreadsheetId: '',
                              googleSpreadsheetName: '',
                            })
                          }
                          className="min-h-[42px] px-3 rounded-xl text-[13px] text-zinc-500 hover:underline"
                        >
                          Disconnect Sheet
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Create or Pick a Google Sheet */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-subtle border border-transparent space-y-2.5">
                    <label className="block text-[13px] font-semibold text-zinc-700 dark:text-zinc-300">
                      Create New MindSpace Spreadsheet
                    </label>
                    <input
                      type="text"
                      value={newSheetTitle}
                      onChange={(e) => setNewSheetTitle(e.target.value)}
                      placeholder="MindSpace — Personal Productivity OS"
                      className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px] min-w-0"
                    />
                    <button
                      type="button"
                      disabled={isSyncing || googleAuthLoading}
                      onClick={async () => {
                        const title = newSheetTitle.trim() || 'MindSpace — Personal Productivity OS';
                        setSheetError(null);
                        setSheetStatus(null);
                        if (!hasSheetsPermissions) {
                          const ok = await grantSheetsPermissions();
                          if (!ok) return;
                        }
                        askConfirm({
                          title: 'Create new Google Spreadsheet?',
                          message: `Create "${title}" in your Google Drive with 11 MindSpace tabs and upload ${workspaceCountsSummary}?`,
                          confirmLabel: 'Create & Sync Sheet',
                          onConfirm: async () => {
                            try {
                              await createAndConnectGoogleSheet(title);
                              setSheetStatus(`Created and connected "${title}"`);
                              setSheetError(null);
                            } catch (err) {
                              setSheetError(err instanceof Error ? err.message : 'Creation failed');
                              throw err;
                            }
                          },
                        });
                      }}
                      className="w-full min-h-[40px] px-3.5 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-60 text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none"
                    >
                      {isSyncing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Creating & Connecting...
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" /> Create & Connect New Sheet
                        </>
                      )}
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-subtle border border-transparent flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <p className="text-[13px] font-semibold text-zinc-700 dark:text-zinc-300">
                        Use an Existing Google Sheet
                      </p>
                      <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                        Browse MindSpace spreadsheets in your Google Drive or paste any Google Sheet URL/ID to inspect and connect.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={googleAuthLoading}
                      onClick={async () => {
                        if (!hasSheetsPermissions) {
                          const ok = await grantSheetsPermissions();
                          if (!ok) return;
                        }
                        setPickerOpen(true);
                        setInspectedMeta(null);
                        loadDriveSpreadsheets();
                      }}
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-surface border border-hairline hover:border-accent text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-accent" /> Browse Drive Spreadsheets
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-subtle border border-transparent space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-200">
                  4-Step Direct Google Sheet Connection (No OAuth checkboxes needed)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
                      showToast('Copied Code.gs to clipboard', 'success');
                    }}
                    className="min-h-[34px] px-3 rounded-xl bg-accent text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Code.gs
                  </button>
                  <button
                    type="button"
                    onClick={() => setScriptModalOpen(true)}
                    className="min-h-[34px] px-3 rounded-xl bg-accent-soft dark:bg-accent/20 text-accent-ink text-[13px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <Code2 className="w-3.5 h-3.5" /> View Code
                  </button>
                </div>
              </div>
              <ol className="list-decimal list-inside text-[12px] text-zinc-600 dark:text-zinc-400 space-y-1 leading-relaxed">
                <li>
                  Create or open any Google Sheet (for example at{' '}
                  <a
                    href="https://sheets.new"
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent underline font-semibold"
                  >
                    sheets.new
                  </a>
                  ).
                </li>
                <li>
                  In that sheet, open <strong>Extensions → Apps Script</strong>, replace the editor contents with the copied <code>Code.gs</code>, and save.
                </li>
                <li>
                  Click <strong>Deploy → New deployment → Web app</strong> (Execute as: <strong>Me</strong>, Who has access: <strong>Anyone</strong>) and authorize.
                </li>
                <li>Paste the generated Web App URL below and click <strong>Connect &amp; Test</strong>.</li>
              </ol>
            </div>

            <div className="space-y-2">
              <label className="block text-[13px] font-semibold text-zinc-500">
                Google Apps Script Web App URL
              </label>
              <input
                type="url"
                value={scriptUrl}
                onChange={(e) => setScriptUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-subtle border border-transparent text-[13px] font-mono min-w-0"
              />
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleTestSheetsConnection}
                  disabled={testingSheet || !scriptUrl.trim()}
                  className="min-h-[42px] px-4 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-45 text-white text-[13px] font-bold inline-flex items-center gap-1.5 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none"
                >
                  {testingSheet ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Connect & Test
                </button>

                {db.settings.storageMode === 'sheets' && (
                  <>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => syncNowWithSheets().catch((e) => setSheetError(e.message))}
                      className="min-h-[42px] px-3.5 rounded-2xl border border-hairline disabled:opacity-45 text-[13px] font-semibold inline-flex items-center gap-1.5"
                    >
                      {isSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                      Push Local Snapshot
                    </button>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => pullFromSheets().catch((e) => setSheetError(e.message))}
                      className="min-h-[42px] px-3.5 rounded-2xl border border-hairline disabled:opacity-45 text-[13px] font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} /> Pull from Sheet
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ storageMode: 'demo' })}
                      className="min-h-[42px] px-3 rounded-xl text-[13px] text-zinc-500 hover:underline"
                    >
                      Switch to Local Device Storage
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {sheetStatus && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-center gap-2 text-[13px] text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{sheetStatus}</span>
          </div>
        )}
        {(storageTab === 'apps-script'
          ? Boolean(sheetError || syncError)
          : storageTab === 'oauth'
            ? !hasGoogleToken && Boolean(sheetError || syncError)
            : Boolean(sheetError)) && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex items-start gap-2 text-[13px] text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {storageTab === 'cloud' ? sheetError : sheetError || syncError}
            </span>
          </div>
        )}
        {db.settings.lastSyncedAt && (
          <p className="text-[12px] text-zinc-400 font-mono-tabular">
            Last synced: {new Date(db.settings.lastSyncedAt).toLocaleString()}
          </p>
        )}
      </section>

      {/* Export & Reset */}
      <section className="card p-5 space-y-3">
        <h2 className="font-display text-[18px] font-extrabold">Backup & Data Export</h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportJSON}
            className="min-h-[42px] px-4 rounded-2xl border border-hairline text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export Full JSON Backup
          </button>
          <button
            type="button"
            onClick={handleExportTasksCSV}
            className="min-h-[42px] px-4 rounded-2xl border border-hairline text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export Tasks CSV
          </button>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() =>
                askConfirm({
                  title: 'Start fresh with a clean workspace?',
                  message:
                    'This clears all current tasks, notes, ideas, projects, brain dumps, and reviews on this device while keeping your name and theme.',
                  confirmLabel: 'Clear Workspace',
                  destructive: true,
                  onConfirm: () => startFreshWorkspace({ onboardingCompleted: true }),
                })
              }
              className="min-h-[42px] px-4 rounded-xl text-[13px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" /> Start Fresh
            </button>
            <button
              type="button"
              onClick={() =>
                askConfirm({
                  title: 'Load sample demo data?',
                  message: 'This replaces your current local workspace with the initial sample tasks, notes, ideas, and projects.',
                  confirmLabel: 'Load Sample Data',
                  destructive: true,
                  onConfirm: async () => {
                    await resetDemoData();
                    await updateSettings({ onboardingCompleted: true });
                  },
                })
              }
              className="min-h-[42px] px-4 rounded-xl text-[13px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Load Sample Data
            </button>
          </div>
        </div>
      </section>

      {/* Google Drive Spreadsheet Picker Modal */}
      <BottomSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Select a Google Spreadsheet"
        subtitle="Choose a spreadsheet from your Google Drive to inspect and connect"
        maxWidthClass="md:max-w-2xl"
      >
        <div className="space-y-3">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const parsedId = extractSpreadsheetId(manualSheetInput);
              if (!parsedId) {
                setSheetError('Paste a valid Google Sheets URL (https://docs.google.com/spreadsheets/d/...) or Spreadsheet ID.');
                return;
              }
              setInspectingManual(true);
              setSheetError(null);
              try {
                const meta = await getSpreadsheetMetadata(parsedId);
                setInspectedMeta(meta);
              } catch (err) {
                setSheetError(err instanceof Error ? err.message : 'Unable to access that Google Sheet.');
              } finally {
                setInspectingManual(false);
              }
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={manualSheetInput}
              onChange={(e) => setManualSheetInput(e.target.value)}
              placeholder="Paste Google Sheet URL or ID to inspect..."
              className="flex-1 min-h-[40px] px-3 rounded-2xl bg-subtle border border-transparent text-[13px] min-w-0"
            />
            <button
              type="submit"
              disabled={inspectingManual || !manualSheetInput.trim()}
              className="min-h-[40px] px-3.5 rounded-xl bg-accent disabled:opacity-45 text-white text-[13px] font-semibold shrink-0 inline-flex items-center gap-1.5"
            >
              {inspectingManual && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Inspect URL
            </button>
          </form>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={driveSearch}
                onChange={(e) => setDriveSearch(e.target.value)}
                placeholder="Filter spreadsheets by name..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-2xl bg-subtle border border-transparent text-[13px]"
              />
            </div>
            <button
              type="button"
              disabled={loadingDrive}
              onClick={loadDriveSpreadsheets}
              className="min-h-[40px] px-3 rounded-2xl border border-hairline text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {sheetError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex items-start gap-2 text-[13px] text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sheetError}</span>
            </div>
          )}

          {inspectedMeta && (
            <div className="p-3.5 rounded-xl bg-accent-soft/60 dark:bg-accent/15 border border-accent/30 space-y-2.5">
              <div>
                <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">{inspectedMeta.title}</p>
                <p className="text-[12px] text-zinc-600 dark:text-zinc-300 mt-0.5">
                  Tabs found ({inspectedMeta.sheetTitles.length}): {inspectedMeta.sheetTitles.join(', ') || 'None'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => {
                    askConfirm({
                      title: 'Initialize & push data to this Google Sheet?',
                      message: `Add any missing MindSpace tabs (BrainDump, Tasks, Subtasks, Notes, Ideas, Projects, ProjectLinks, Reviews, AIHistory, Settings, ActivityLog) to "${inspectedMeta.title}" and write ${workspaceCountsSummary}? Existing tabs with other names will remain untouched.`,
                      confirmLabel: 'Initialize & Push Data',
                      onConfirm: async () => {
                        try {
                          await connectExistingGoogleSheet(inspectedMeta.spreadsheetId, 'push');
                          setPickerOpen(false);
                          setSheetStatus(`Connected & synced to "${inspectedMeta.title}"`);
                          setSheetError(null);
                        } catch (err) {
                          setSheetError(err instanceof Error ? err.message : 'Sync failed');
                        }
                      },
                    });
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-accent text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                >
                  <UploadCloud className="w-3.5 h-3.5" /> Initialize & Push Local Data
                </button>
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => {
                    askConfirm({
                      title: 'Load workspace from this Google Sheet?',
                      message: `Replace your current local browser data with the MindSpace tabs stored in "${inspectedMeta.title}"?`,
                      confirmLabel: 'Load from Sheet',
                      destructive: true,
                      onConfirm: async () => {
                        try {
                          await connectExistingGoogleSheet(inspectedMeta.spreadsheetId, 'pull');
                          setPickerOpen(false);
                          setSheetStatus(`Loaded workspace from "${inspectedMeta.title}"`);
                          setSheetError(null);
                        } catch (err) {
                          setSheetError(err instanceof Error ? err.message : 'Load failed');
                        }
                      },
                    });
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-surface border border-hairline text-[13px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Load Existing MindSpace Data
                </button>
              </div>
            </div>
          )}

          {loadingDrive ? (
            <div className="py-10 text-center text-[13px] text-zinc-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-accent" /> Loading your Google Drive spreadsheets...
            </div>
          ) : (
            <div className="divide-y divide-hairline dark:divide-hairline max-h-[320px] overflow-y-auto rounded-2xl border border-hairline">
              {driveFiles
                .filter((f) =>
                  driveSearch.trim() ? f.name.toLowerCase().includes(driveSearch.trim().toLowerCase()) : true
                )
                .map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={async () => {
                      try {
                        const meta = await getSpreadsheetMetadata(file.id);
                        setInspectedMeta(meta);
                      } catch (err) {
                        setSheetError(err instanceof Error ? err.message : 'Failed to inspect spreadsheet');
                      }
                    }}
                    className={`w-full text-left p-3 hover:bg-canvas dark:hover:bg-surface flex items-center justify-between gap-2 transition-colors ${
                      inspectedMeta?.spreadsheetId === file.id ? 'bg-accent-soft/50 dark:bg-accent/10' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">{file.name}</p>
                        {file.modifiedTime && (
                          <p className="text-[12px] text-zinc-400">
                            Updated {new Date(file.modifiedTime).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="text-[12px] font-semibold text-accent shrink-0">Inspect</span>
                  </button>
                ))}
              {driveFiles.length === 0 && !loadingDrive && (
                <p className="p-6 text-center text-[13px] text-zinc-500">
                  No spreadsheets found in your Google Drive. Create a new MindSpace spreadsheet instead.
                </p>
              )}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Apps Script Modal */}
      <BottomSheet
        open={scriptModalOpen}
        onClose={() => setScriptModalOpen(false)}
        title="Google Apps Script Integration (Code.gs)"
        subtitle="Creates 11 worksheets: BrainDump, Tasks, Subtasks, Notes, Ideas, Projects, ProjectLinks, Reviews, AIHistory, Settings, ActivityLog"
        maxWidthClass="md:max-w-3xl"
        footer={
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
              showToast('Copied Apps Script code', 'success');
            }}
            className="w-full min-h-[44px] rounded-xl bg-accent text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Copy className="w-4 h-4" /> Copy Code.gs to Clipboard
          </button>
        }
      >
        <pre className="p-4 rounded-xl bg-canvas text-zinc-200 text-[13px] font-mono overflow-x-auto leading-relaxed">
          {GOOGLE_APPS_SCRIPT_CODE}
        </pre>
      </BottomSheet>
    </div>
  );
};

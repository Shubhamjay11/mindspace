import React, { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Brain,
  CalendarClock,
  CheckSquare,
  Compass,
  FileText,
  FolderKanban,
  Home,
  Map,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  CalendarDays,
  CalendarRange,
  WifiOff,
  AlertCircle,
  Clock,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ScreenId } from '../../types/mindspace';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { BottomSheet } from '../ui/BottomSheet';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { getLocalDateKey, isOverdueDateKey, formatReadableDate } from '../../utils/date';

const SCREEN_TITLES: Record<ScreenId, string> = {
  home: 'MindSpace',
  'brain-dump': 'Brain Dump',
  'ai-organise': 'AI Organise',
  tasks: 'Tasks',
  journal: 'Daily Journal',
  'notes-ideas': 'Notes & Ideas',
  projects: 'Projects',
  'ai-companion': 'AI Companion',
  planner: 'Daily Planner',
  'daily-review': 'Daily Review',
  'weekly-review': 'Weekly Review',
  'journey-map': 'App Mind Map',
  search: 'Global Search',
  settings: 'Settings',
};

interface NavItem {
  id: ScreenId;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const DESKTOP_PRIMARY_NAV: NavItem[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'brain-dump', label: 'Brain Dump', icon: Brain },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'notes-ideas', label: 'Notes & Ideas', icon: FileText },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'ai-companion', label: 'AI Companion', icon: Sparkles },
];

const DESKTOP_SECONDARY_NAV: NavItem[] = [
  { id: 'journey-map', label: 'App Mind Map', icon: Map },
  { id: 'planner', label: 'Daily Planner', icon: CalendarClock },
  { id: 'daily-review', label: 'Daily Review', icon: CalendarDays },
  { id: 'weekly-review', label: 'Weekly Review', icon: CalendarRange },
  { id: 'search', label: 'Global Search', icon: Search },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    screen,
    navigateTo,
    toggleTheme,
    syncError,
    hasGoogleToken,
    pendingSheetsChanges,
    cloudUser,
    cloudEmailVerified,
    pendingCloudChanges,
    isSyncing,
    signInWithGoogleAccount,
    syncNowToGoogleWorkspaceSheet,
    syncNowToCloud,
    askConfirm,
  } = useApp();
  const isOnline = useOnlineStatus();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [oauthBannerDismissed, setOauthBannerDismissed] = useState(false);

  const todayKey = getLocalDateKey();

  const reminderItems = useMemo(() => {
    return db.tasks.filter(
      (t) =>
        !t.archived &&
        t.status !== 'Done' &&
        (Boolean(t.reminderAt) || isOverdueDateKey(t.dueDate, todayKey) || t.dueDate === todayKey)
    );
  }, [db.tasks, todayKey]);

  const overdueCount = useMemo(
    () => db.tasks.filter((t) => !t.archived && t.status !== 'Done' && isOverdueDateKey(t.dueDate, todayKey)).length,
    [db.tasks, todayKey]
  );

  const isSecondaryActive =
    screen === 'journal' ||
    screen === 'journey-map' ||
    screen === 'notes-ideas' ||
    screen === 'planner' ||
    screen === 'daily-review' ||
    screen === 'weekly-review' ||
    screen === 'settings' ||
    screen === 'search';

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-[#FAF9F6] dark:bg-[#121316] text-zinc-900 dark:text-zinc-100">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#16181D] sticky top-0 h-dvh transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-[#E6E3DC] dark:border-[#2A2D36]">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="text-left focus:outline-none whitespace-nowrap shrink-0"
            >
              <span className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                MindSpace
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <div className="p-3 flex-1 overflow-y-auto space-y-5">
          {/* Brain Dump Canvas CTA */}
          <button
            type="button"
            onClick={() => navigateTo('brain-dump')}
            className={`w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white font-medium text-sm transition-colors ${
              sidebarCollapsed ? 'px-0' : 'px-3.5'
            }`}
            title="Empty your mind in Brain Dump"
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="whitespace-nowrap">New Brain Dump</span>}
          </button>

          {/* Primary Nav */}
          <nav aria-label="Primary navigation" className="space-y-1">
            {DESKTOP_PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = screen === item.id || (item.id === 'brain-dump' && screen === 'ai-organise');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  title={item.label}
                  className={`w-full min-h-[42px] flex items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#F2EEFF] text-[#5B3CE0] dark:bg-[#7C5CFC]/20 dark:text-[#C4B5FD]'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-zinc-100'
                  } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </button>
              );
            })}
          </nav>

          <div className="border-t border-[#E6E3DC] dark:border-[#2A2D36] pt-4">
            {!sidebarCollapsed && (
              <p className="px-3 mb-2 text-xs font-medium text-zinc-400 dark:text-zinc-500">
                Workspace
              </p>
            )}
            <nav aria-label="Secondary navigation" className="space-y-1">
              {DESKTOP_SECONDARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = screen === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    title={item.label}
                    className={`w-full min-h-[40px] flex items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#F2EEFF] text-[#5B3CE0] dark:bg-[#7C5CFC]/20 dark:text-[#C4B5FD]'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-zinc-100'
                    } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    {!sidebarCollapsed && <span>{item.label}</span>}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-[#E6E3DC] dark:border-[#2A2D36] space-y-2">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() =>
                navigateTo('settings', {
                  focusSection:
                    db.settings.storageMode === 'cloud'
                      ? 'cloud-sync'
                      : db.settings.storageMode === 'sheets'
                      ? 'apps-script'
                      : 'cloud-sync',
                })
              }
              className="w-full text-left px-3 py-2 rounded-xl bg-[#FAF9F6] dark:bg-[#1E2026] border border-[#E6E3DC] dark:border-[#2A2D36] hover:border-[#7C5CFC]/50 transition-colors"
            >
              <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                {db.settings.storageMode === 'cloud'
                  ? 'MindSpace Cloud Sync'
                  : db.settings.storageMode === 'google-oauth'
                  ? 'Google Sheets (OAuth)'
                  : db.settings.storageMode === 'sheets'
                  ? 'Google Sheets Sync'
                  : 'Connect Cloud / Sheets'}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                {db.settings.storageMode === 'cloud'
                  ? !cloudUser
                    ? 'Sign in to resume sync'
                    : !cloudEmailVerified
                    ? 'Verify email to unlock sync'
                    : pendingCloudChanges > 0
                    ? isSyncing
                      ? 'Syncing changes to cloud...'
                      : `${pendingCloudChanges} change(s) syncing`
                    : `Synced (${cloudUser.email})`
                  : db.settings.storageMode === 'google-oauth'
                  ? !hasGoogleToken
                    ? 'Sign in to resume sync'
                    : pendingSheetsChanges > 0
                    ? `${pendingSheetsChanges} change(s) ready to sync`
                    : db.settings.googleSpreadsheetName || 'Connected to Drive'
                  : db.settings.storageMode === 'sheets'
                  ? syncError
                    ? 'Sync error — check Settings'
                    : 'Connected via Apps Script'
                  : 'Saved on this device'}
              </p>
            </button>
          )}
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'}`}>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={db.settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {db.settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {!sidebarCollapsed && <PWAInstallButton compact />}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top App Bar (Mobile compact 52px + Desktop clean bar) */}
        <header className="sticky top-0 z-30 h-[52px] md:h-14 px-4 md:px-6 flex items-center justify-between gap-4 bg-[#FAF9F6]/90 dark:bg-[#121316]/90 backdrop-blur-md border-b border-[#E6E3DC] dark:border-[#2A2D36]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Open workspace menu"
              className="md:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base md:text-lg font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {SCREEN_TITLES[screen]}
            </h1>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('search')}
              aria-label="Global Search"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setRemindersOpen(true)}
              aria-label="Reminders and due items"
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {overdueCount > 0 && (
                <span className="absolute top-2 right-2 text-[10px] font-mono-tabular font-semibold leading-none px-1 py-0.5 rounded bg-orange-600 text-white">
                  {overdueCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigateTo('settings')}
              aria-label="Settings"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <SettingsIcon className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Honest Connectivity / Sync Status Strip (only when offline or sync error) */}
        {!isOnline && (
          <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>You are offline. Changes and Brain Dump drafts are saved locally.</span>
          </div>
        )}

        {db.settings.storageMode === 'google-oauth' && !hasGoogleToken && !oauthBannerDismissed && (
          <div className="px-4 py-2 bg-[#F2EEFF] dark:bg-[#7C5CFC]/15 border-b border-[#7C5CFC]/25 flex items-center justify-between gap-2 text-xs text-[#5B3CE0] dark:text-[#C4B5FD]">
            <span className="truncate">
              {pendingSheetsChanges > 0
                ? `${pendingSheetsChanges} change${pendingSheetsChanges === 1 ? '' : 's'} saved on this device. Sign in to sync with “${db.settings.googleSpreadsheetName || 'your spreadsheet'}”.`
                : `Saved on this device · Sign in with Google when ready to sync “${db.settings.googleSpreadsheetName || 'your spreadsheet'}”.`}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => signInWithGoogleAccount()}
                className="font-semibold underline whitespace-nowrap"
              >
                Sign in with Google
              </button>
              <button
                type="button"
                onClick={() => setOauthBannerDismissed(true)}
                aria-label="Dismiss sync reminder"
                className="p-1 rounded-md hover:bg-[#7C5CFC]/15"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {db.settings.storageMode === 'cloud' && (!cloudUser || !cloudEmailVerified) && !oauthBannerDismissed && (
          <div className="px-4 py-2 bg-[#F2EEFF] dark:bg-[#7C5CFC]/15 border-b border-[#7C5CFC]/25 flex items-center justify-between gap-2 text-xs text-[#5B3CE0] dark:text-[#C4B5FD]">
            <span className="truncate">
              {!cloudUser
                ? 'Saved on this device · Sign in to your MindSpace Cloud Account in Settings to resume multi-device sync.'
                : `Signed in as ${cloudUser.email} · Verify your email in Settings to activate Cloud Firestore sync.`}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigateTo('settings', { focusSection: 'cloud-sync' })}
                className="font-semibold underline whitespace-nowrap"
              >
                Open Cloud Settings
              </button>
              <button
                type="button"
                onClick={() => setOauthBannerDismissed(true)}
                aria-label="Dismiss sync reminder"
                className="p-1 rounded-md hover:bg-[#7C5CFC]/15"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {db.settings.storageMode === 'cloud' && cloudUser && cloudEmailVerified && pendingCloudChanges > 0 && (
          <div className="px-4 py-2 bg-[#F2EEFF]/70 dark:bg-[#7C5CFC]/10 border-b border-[#7C5CFC]/20 flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-200">
            <span className="truncate">
              {isSyncing
                ? 'Syncing recent changes to Cloud Firestore...'
                : `${pendingCloudChanges} change${pendingCloudChanges === 1 ? '' : 's'} queued for Cloud Sync.`}
            </span>
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => syncNowToCloud(false).catch(() => {})}
              className="font-semibold text-[#5B3CE0] dark:text-[#C4B5FD] underline whitespace-nowrap shrink-0"
            >
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
        )}

        {db.settings.storageMode === 'google-oauth' && hasGoogleToken && pendingSheetsChanges > 0 && (
          <div className="px-4 py-2 bg-[#F2EEFF]/70 dark:bg-[#7C5CFC]/10 border-b border-[#7C5CFC]/20 flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-200">
            <span className="truncate">
              {pendingSheetsChanges} local change{pendingSheetsChanges === 1 ? '' : 's'} ready to sync to &ldquo;{db.settings.googleSpreadsheetName || 'Google Sheet'}&rdquo;.
            </span>
            <button
              type="button"
              disabled={isSyncing}
              onClick={() =>
                askConfirm({
                  title: 'Sync changes to Google Sheets?',
                  message: `Update "${db.settings.googleSpreadsheetName || db.settings.googleSpreadsheetId}" with your ${pendingSheetsChanges} recent change(s)?`,
                  confirmLabel: 'Sync Now',
                  onConfirm: async () => {
                    try {
                      await syncNowToGoogleWorkspaceSheet();
                    } catch {
                      // AppContext already surfaces toast and syncError banner
                    }
                  },
                })
              }
              className="font-semibold text-[#5B3CE0] dark:text-[#C4B5FD] underline whitespace-nowrap shrink-0"
            >
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
        )}

        {syncError && (
          <div className="px-4 py-2 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900 flex items-center justify-between gap-2 text-xs text-red-700 dark:text-red-300">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="truncate">{syncError}</span>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('settings')}
              className="font-semibold underline whitespace-nowrap shrink-0"
            >
              Settings
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-8 py-5 pb-24 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (Home, Tasks, Capture +, Projects, AI) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#16181D]/95 backdrop-blur-md border-t border-[#E6E3DC] dark:border-[#2A2D36] pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-[60px] px-1">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
              screen === 'home' ? 'text-[#7C5CFC] dark:text-[#A78BFA]' : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium">Home</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('tasks')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
              screen === 'tasks' ? 'text-[#7C5CFC] dark:text-[#A78BFA]' : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <CheckSquare className="w-5 h-5" />
            <span className="text-[10px] font-medium">Tasks</span>
          </button>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => navigateTo('brain-dump')}
              aria-label="Capture thought"
              className={`min-h-[46px] min-w-[54px] -mt-3 rounded-2xl flex flex-col items-center justify-center shadow-md transition-transform active:scale-95 ${
                screen === 'brain-dump' || screen === 'ai-organise'
                  ? 'bg-[#5B3CE0] text-white'
                  : 'bg-[#7C5CFC] text-white'
              }`}
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('projects')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
              screen === 'projects' ? 'text-[#7C5CFC] dark:text-[#A78BFA]' : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <FolderKanban className="w-5 h-5" />
            <span className="text-[10px] font-medium">Projects</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('ai-companion')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
              screen === 'ai-companion' ? 'text-[#7C5CFC] dark:text-[#A78BFA]' : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Sparkles className="w-5 h-5" />
            <span className="text-[10px] font-medium">AI</span>
          </button>
        </div>
      </nav>

      {/* Mobile Secondary Navigation Sheet */}
      <BottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="MindSpace Navigation"
        subtitle={
          db.settings.storageMode === 'cloud'
            ? `Cloud Sync · ${cloudUser?.email || 'MindSpace Cloud'}`
            : db.settings.storageMode === 'google-oauth'
            ? `Google Sheets · ${db.settings.googleSpreadsheetName || 'OAuth'}`
            : db.settings.storageMode === 'sheets'
            ? 'Google Sheets · Apps Script'
            : 'Local Device Storage'
        }
      >
        <div className="space-y-2">
          {[
            { id: 'journal' as ScreenId, label: 'Daily Journal', desc: 'Mindfulness prompts, mood check-in & past entries', icon: BookOpen },
            { id: 'journey-map' as ScreenId, label: 'App Mind Map', desc: 'Visual screen-by-screen user journey & actions', icon: Map },
            { id: 'notes-ideas' as ScreenId, label: 'Notes & Ideas', desc: 'Rich notes, learnings, and idea pipeline', icon: FileText },
            { id: 'planner' as ScreenId, label: 'Daily Planner', desc: 'Time-block tasks and generate a daily plan', icon: CalendarClock },
            { id: 'daily-review' as ScreenId, label: 'Daily Review', desc: 'Wrap up today and carry priorities forward', icon: CalendarDays },
            { id: 'weekly-review' as ScreenId, label: 'Weekly Review', desc: 'Spot postponed tasks and project momentum', icon: CalendarRange },
            { id: 'brain-dump' as ScreenId, label: 'Brain Dump', desc: 'Empty messy thoughts and convert to tasks with AI', icon: Brain },
            { id: 'search' as ScreenId, label: 'Global Search', desc: 'Keyword and AI semantic search across records', icon: Search },
            { id: 'settings' as ScreenId, label: 'Settings & Sync', desc: 'Theme, Cloud Account, Google Sheets, backup', icon: SettingsIcon },
          ].map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  navigateTo(item.id);
                  setMoreOpen(false);
                }}
                className={`w-full min-h-[52px] flex items-center gap-3.5 px-3.5 py-2.5 rounded-2xl text-left transition-colors ${
                  active
                    ? 'bg-[#F2EEFF] text-[#5B3CE0] dark:bg-[#7C5CFC]/20 dark:text-[#C4B5FD]'
                    : 'hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium">{item.label}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{item.desc}</div>
                </div>
              </button>
            );
          })}

          <div className="pt-3 border-t border-[#E6E3DC] dark:border-[#2A2D36] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-[44px] flex-1 flex items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] text-sm font-medium"
            >
              {db.settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {db.settings.theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            </button>
            <PWAInstallButton />
          </div>

          {isSecondaryActive && (
            <p className="text-[11px] text-center text-zinc-400 pt-1">
              Viewing {SCREEN_TITLES[screen]}
            </p>
          )}
        </div>
      </BottomSheet>

      {/* Reminders & Due Items Sheet */}
      <BottomSheet
        open={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        title="Reminders & Deadlines"
        subtitle={`${reminderItems.length} item${reminderItems.length === 1 ? '' : 's'} needing attention`}
      >
        {reminderItems.length === 0 ? (
          <div className="py-8 text-center">
            <Compass className="w-8 h-8 mx-auto text-zinc-400 mb-2" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">All caught up</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              No overdue tasks or active reminders for today.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36]">
            {reminderItems.map((task) => {
              const overdue = isOverdueDateKey(task.dueDate, todayKey);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => {
                    setRemindersOpen(false);
                    navigateTo('tasks', { taskId: task.id });
                  }}
                  className="w-full py-3 flex items-start justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 rounded-xl px-2 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {task.title}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
                      {overdue ? (
                        <span className="text-orange-600 dark:text-orange-400 font-medium">
                          Overdue ({formatReadableDate(task.dueDate!)})
                        </span>
                      ) : task.dueDate ? (
                        <span>Due {formatReadableDate(task.dueDate)}</span>
                      ) : null}
                      {task.reminderAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400">
                            <Clock className="w-3 h-3" />
                            {task.reminderAt}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#7C5CFC] shrink-0">Open</span>
                </button>
              );
            })}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};

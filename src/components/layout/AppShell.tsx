import React, { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CheckSquare,
  FileText,
  FolderKanban,
  Goal,
  Home,
  LayoutGrid,
  MessageCircle,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Repeat,
  Search,
  Settings as SettingsIcon,
  Sun,
  WifiOff,
  AlertCircle,
  Clock,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ScreenId } from '../../types/mindspace';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useReminderNotifications } from '../../hooks/useReminderNotifications';
import { BottomSheet } from '../ui/BottomSheet';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { Logo } from '../ui/Logo';
import { getLocalDateKey, isOverdueDateKey, formatReadableDate } from '../../utils/date';

const SCREEN_TITLES: Record<ScreenId, string> = {
  home: 'Home',
  goals: 'Goals',
  habits: 'Habits',
  'brain-dump': 'Capture',
  'ai-organise': 'Review',
  tasks: 'Tasks',
  journal: 'Journal',
  'notes-ideas': 'Notes & Ideas',
  projects: 'Projects',
  ask: 'Ask',
  settings: 'Settings',
};

interface NavItem {
  id: ScreenId;
  label: string;
  icon: React.FC<{ className?: string }>;
}

// The few places people go every day.
const PRIMARY_NAV: NavItem[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'notes-ideas', label: 'Notes', icon: FileText },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'ask', label: 'Ask', icon: MessageCircle },
];

// Everything else, one tap away.
const MORE_GROUPS: Array<{ heading: string; items: NavItem[] }> = [
  {
    heading: 'Where you are heading',
    items: [
      { id: 'goals', label: 'Goals', icon: Goal },
      { id: 'habits', label: 'Habits', icon: Repeat },
      { id: 'projects', label: 'Projects', icon: FolderKanban },
    ],
  },
  {
    heading: 'App',
    items: [{ id: 'settings', label: 'Settings', icon: SettingsIcon }],
  },
];

const MOBILE_TABS: NavItem[] = PRIMARY_NAV;

const MORE_IDS = new Set<ScreenId>(MORE_GROUPS.flatMap((g) => g.items.map((i) => i.id)));

function navClass(active: boolean, collapsed: boolean) {
  return `w-full min-h-[42px] flex items-center gap-3 rounded-2xl px-3 text-[15px] transition-colors whitespace-nowrap ${
    active ? 'bg-accent-soft text-accent-ink font-extrabold' : 'font-semibold text-ink-2 hover:bg-subtle hover:text-ink'
  } ${collapsed ? 'justify-center px-0' : ''}`;
}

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
  const [notifyPermission, setNotifyPermission] = useState(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );
  useReminderNotifications(db.tasks);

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


  const isCapture = screen === 'brain-dump' || screen === 'ai-organise';

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-canvas text-ink">
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-hairline bg-surface sticky top-0 h-dvh transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[240px]'
        }`}
      >
        <div className={`h-14 px-4 flex items-center border-b border-hairline ${sidebarCollapsed ? 'justify-center' : 'justify-between'}`}>
          {!sidebarCollapsed && (
            <button type="button" onClick={() => navigateTo('home')} aria-label="MindSpace home" className="shrink-0 rounded-lg">
              <Logo size={26} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-muted hover:text-ink hover:bg-subtle transition-colors"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <div className="p-3 flex-1 overflow-y-auto">
          {screen !== 'home' && (
          <button
            type="button"
            onClick={() => navigateTo('brain-dump')}
            title="Capture a thought"
            className={`mb-4 w-full min-h-[46px] flex items-center justify-center gap-2 rounded-2xl bg-accent hover:bg-accent-hover text-white font-extrabold text-[15px] shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none transition-[background-color,transform,box-shadow] duration-150 ${
              sidebarCollapsed ? 'px-0' : 'px-3.5'
            }`}
          >
            <PenLine className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Capture</span>}
          </button>
          )}

          <nav aria-label="Main" className="space-y-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  title={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={navClass(active, sidebarCollapsed)}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {MORE_GROUPS.map((group) => (
            <div key={group.heading} className="mt-5 pt-4 border-t border-hairline">
              {!sidebarCollapsed && <h2 className="px-3 mb-1.5 text-[13px] font-extrabold text-muted">{group.heading}</h2>}
              <nav aria-label={group.heading} className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = screen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      title={item.label}
                      aria-current={active ? 'page' : undefined}
                      className={navClass(active, sidebarCollapsed)}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {!sidebarCollapsed && <span>{item.label}</span>}
                    </button>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>

        <div className="p-3 border-t border-hairline space-y-2">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => navigateTo('settings', { focusSection: db.settings.storageMode === 'sheets' ? 'apps-script' : 'cloud-sync' })}
              className="w-full text-left px-3 py-2 rounded-lg border border-hairline hover:border-accent/50 transition-colors"
            >
              <p className="text-[12px] font-semibold text-ink truncate">
                {db.settings.storageMode === 'cloud'
                  ? 'Cloud sync'
                  : db.settings.storageMode === 'google-oauth' || db.settings.storageMode === 'sheets'
                  ? 'Google Sheets'
                  : 'Saved on this device'}
              </p>
              <p className="text-[12px] text-muted truncate mt-0.5">
                {db.settings.storageMode === 'cloud'
                  ? !cloudUser
                    ? 'Sign in to resume sync'
                    : !cloudEmailVerified
                    ? 'Verify email to unlock sync'
                    : pendingCloudChanges > 0
                    ? isSyncing
                      ? 'Syncing…'
                      : `${pendingCloudChanges} change(s) waiting`
                    : 'Up to date'
                  : db.settings.storageMode === 'google-oauth'
                  ? !hasGoogleToken
                    ? 'Sign in to resume sync'
                    : pendingSheetsChanges > 0
                    ? `${pendingSheetsChanges} change(s) ready`
                    : db.settings.googleSpreadsheetName || 'Connected'
                  : db.settings.storageMode === 'sheets'
                  ? syncError
                    ? 'Sync problem: open Settings'
                    : 'Connected via Apps Script'
                  : 'Turn on sync in Settings'}
              </p>
            </button>
          )}
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'}`}>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={db.settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-ink-2 hover:bg-subtle transition-colors"
            >
              {db.settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {!sidebarCollapsed && <PWAInstallButton compact />}
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-[52px] md:h-14 px-4 md:px-8 flex items-center justify-between gap-4 bg-canvas border-b border-hairline">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="md:hidden"><Logo size={26} /></span>
            <span className="sr-only">{SCREEN_TITLES[screen]}</span>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('ask')}
              aria-label="Ask or search"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-ink-2 hover:bg-subtle transition-colors"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setRemindersOpen(true)}
              aria-label={overdueCount > 0 ? `Reminders, ${overdueCount} overdue` : 'Reminders'}
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-ink-2 hover:bg-subtle transition-colors"
            >
              <Bell className="w-5 h-5" />
              {overdueCount > 0 && (
                <span className="absolute top-2 right-1.5 min-w-[18px] text-center text-[12px] tabular-nums font-bold leading-[18px] px-1 rounded-full bg-ink text-canvas">
                  {overdueCount}
                </span>
              )}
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
          <div className="px-4 py-2 bg-accent-soft dark:bg-accent/15 border-b border-accent/25 flex items-center justify-between gap-2 text-xs text-accent-ink">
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
                className="p-1 rounded-md hover:bg-accent/15"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {db.settings.storageMode === 'cloud' && (!cloudUser || !cloudEmailVerified) && !oauthBannerDismissed && (
          <div className="px-4 py-2 bg-accent-soft dark:bg-accent/15 border-b border-accent/25 flex items-center justify-between gap-2 text-xs text-accent-ink">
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
                className="p-1 rounded-md hover:bg-accent/15"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {db.settings.storageMode === 'cloud' && cloudUser && cloudEmailVerified && pendingCloudChanges > 0 && (
          <div className="px-4 py-2 bg-accent-soft/70 dark:bg-accent/10 border-b border-accent/20 flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-200">
            <span className="truncate">
              {isSyncing
                ? 'Syncing recent changes to Cloud Firestore...'
                : `${pendingCloudChanges} change${pendingCloudChanges === 1 ? '' : 's'} queued for Cloud Sync.`}
            </span>
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => syncNowToCloud(false).catch(() => {})}
              className="font-semibold text-accent-ink underline whitespace-nowrap shrink-0"
            >
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
        )}

        {db.settings.storageMode === 'google-oauth' && hasGoogleToken && pendingSheetsChanges > 0 && (
          <div className="px-4 py-2 bg-accent-soft/70 dark:bg-accent/10 border-b border-accent/20 flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-200">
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
              className="font-semibold text-accent-ink underline whitespace-nowrap shrink-0"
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


        <main className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-8 py-5 md:py-8 pb-28 md:pb-12">
          {children}
        </main>
      </div>

      {/* Capture stays one tap away; Home carries the full capture box instead */}
      {screen !== 'home' && screen !== 'ask' && !isCapture && (
        <button
          type="button"
          onClick={() => navigateTo('brain-dump')}
          aria-label="Capture a thought"
          className="md:hidden fixed right-4 bottom-[calc(82px+env(safe-area-inset-bottom,0px))] z-40 h-14 w-14 rounded-full bg-accent text-white flex items-center justify-center shadow-[0_6px_16px_rgba(43,35,64,0.26)] active:scale-95 transition-transform"
        >
          <PenLine className="w-6 h-6" />
        </button>
      )}

      <nav aria-label="Main" className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface rounded-t-[24px] shadow-[0_-8px_24px_-12px_rgba(43,35,64,0.25)] pb-safe">
        <div className="grid grid-cols-6 h-[66px]">
          {MOBILE_TABS.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${active ? 'text-accent-ink' : 'text-muted'}`}
              >
                <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${active ? 'bg-accent-soft' : ''}`}>
                  <Icon className="w-[22px] h-[22px]" />
                </span>
                <span className={`text-[12px] ${active ? 'font-extrabold' : 'font-semibold'}`}>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More destinations"
            className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${MORE_IDS.has(screen) ? 'text-accent-ink' : 'text-muted'}`}
          >
            <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${MORE_IDS.has(screen) ? 'bg-accent-soft' : ''}`}>
              <LayoutGrid className="w-[22px] h-[22px]" />
            </span>
            <span className={`text-[12px] ${MORE_IDS.has(screen) ? 'font-extrabold' : 'font-semibold'}`}>More</span>
          </button>
        </div>
      </nav>

      <BottomSheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <div>
          {MORE_GROUPS.map((group) => (
            <section key={group.heading} className="py-2 first:pt-0">
              <h3 className="px-1 pb-1.5 text-[12px] font-semibold text-muted">{group.heading}</h3>
              <div className="grid grid-cols-3 gap-2">
                {group.items.map((item) => {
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
                      aria-current={active ? 'page' : undefined}
                      className={`min-h-[80px] flex flex-col items-center justify-center gap-1.5 rounded-[20px] px-2 text-center transition-colors ${
                        active ? 'bg-accent-soft text-accent-ink' : 'bg-subtle text-ink hover:brightness-95'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="text-[13px] font-bold leading-tight">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          <div className="mt-3 pt-3 border-t border-hairline flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-[44px] flex-1 flex items-center justify-center gap-2 rounded-xl border border-hairline text-[14px] font-medium"
            >
              {db.settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {db.settings.theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </BottomSheet>


      {/* Reminders & Due Items Sheet */}
      <BottomSheet
        open={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        title="Reminders & Deadlines"
        subtitle={`${reminderItems.length} item${reminderItems.length === 1 ? '' : 's'} needing attention`}
      >
        {notifyPermission === 'default' && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-tasks-soft px-4 py-3">
            <p className="text-[14px] font-semibold text-ink">Get a notification when a reminder is due.</p>
            <button
              type="button"
              onClick={async () => setNotifyPermission(await Notification.requestPermission())}
              className="min-h-[44px] shrink-0 rounded-2xl bg-accent px-4 text-[14px] font-extrabold text-white"
            >
              Turn on
            </button>
          </div>
        )}
        {notifyPermission === 'denied' && (
          <p className="mb-3 rounded-2xl bg-subtle px-4 py-3 text-[14px] text-ink-2">
            Notifications are blocked for MindSpace. Allow them in your browser's site settings to get reminders.
          </p>
        )}
        {reminderItems.length === 0 ? (
          <div className="py-8 text-center">
            <Bell className="w-8 h-8 mx-auto text-zinc-400 mb-2" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">All caught up</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              No overdue tasks or active reminders for today.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-hairline dark:divide-hairline">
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
                  <span className="text-xs font-medium text-accent shrink-0">Open</span>
                </button>
              );
            })}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};

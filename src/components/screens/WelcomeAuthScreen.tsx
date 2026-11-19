import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, FileSpreadsheet, Loader2, LogOut, MailCheck, Moon, Sun } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Logo } from '../ui/Logo';
import { SkyHero } from '../ui/SkyHero';
import { formatReadableDate } from '../../utils/date';

// What capture does today: one message in, sorted items out for you to approve.
const EXAMPLE_CAPTURE =
  'Call the dentist tomorrow at 9:30, trim the Q4 roadmap before Friday, and read that calm-tech article this weekend.';
const EXAMPLE_RESULT = [
  { title: 'Call the dentist', kind: 'Reminder', when: 'Tomorrow 09:30' },
  { title: 'Trim the Q4 roadmap', kind: 'Task', when: 'By Friday' },
  { title: 'Calm-tech article', kind: 'Note', when: 'This weekend' },
];

export const WelcomeAuthScreen: React.FC = () => {
  const {
    db,
    cloudUser,
    cloudEmailVerified,
    cloudAuthLoading,
    cloudAuthError,
    isSyncing,
    signUpCloudAccount,
    signInCloudAccount,
    sendCloudPasswordReset,
    resendCloudVerification,
    checkCloudVerification,
    pullFromCloud,
    signOutGoogleAccount,
    updateSettings,
    startFreshWorkspace,
    toggleTheme,
    navigateTo,
  } = useApp();

  const [nameInput, setNameInput] = useState(() =>
    db.settings.userName && db.settings.userName !== 'Alex' ? db.settings.userName : ''
  );
  const [workspaceStarter, setWorkspaceStarter] = useState<'fresh' | 'sample'>('fresh');
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [syncOpen, setSyncOpen] = useState(false);
  const [syncOptionTab, setSyncOptionTab] = useState<'cloud' | 'sheets'>('cloud');
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [localAuthNotice, setLocalAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    if (cloudUser?.displayName && !nameInput.trim()) {
      setNameInput(cloudUser.displayName);
      setNameError(null);
    }
  }, [cloudUser, nameInput]);

  useEffect(() => {
    if (cloudUser) setSyncOpen(true);
  }, [cloudUser]);

  const handleEnterWorkspace = async (targetSection?: 'cloud-sync' | 'google-sheets' | 'apps-script') => {
    const cleanName = nameInput.trim() || cloudUser?.displayName?.trim() || cloudUser?.email?.split('@')[0] || '';
    if (!cleanName) {
      setNameError('Add your name so MindSpace knows what to call you.');
      return;
    }
    setSubmitting(true);
    try {
      const patch = {
        userName: cleanName,
        onboardingCompleted: true,
        ...(cloudUser && cloudEmailVerified ? { storageMode: 'cloud' as const } : {}),
      };
      if (workspaceStarter === 'fresh') {
        await startFreshWorkspace(patch, true);
      } else {
        await updateSettings(patch);
      }
      navigateTo(targetSection ? 'settings' : 'home', targetSection ? { focusSection: targetSection } : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloudAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalAuthNotice(null);
    if (!emailInput.trim() || !passwordInput) {
      setLocalAuthNotice('Enter your email and a password.');
      return;
    }
    if (authMode === 'signup') {
      const displayName = nameInput.trim() || emailInput.trim().split('@')[0] || 'MindSpace User';
      const user = await signUpCloudAccount(emailInput, passwordInput, displayName);
      if (user && !nameInput.trim()) setNameInput(displayName);
    } else {
      const user = await signInCloudAccount(emailInput, passwordInput);
      if (user) {
        if (!nameInput.trim()) setNameInput(user.displayName || user.email?.split('@')[0] || 'MindSpace User');
        if (user.emailVerified) {
          const loaded = await pullFromCloud(true).catch(() => false);
          if (loaded) navigateTo('home');
        }
      }
    }
  };

  const field =
    'w-full min-h-[48px] px-3.5 rounded-2xl bg-subtle border border-transparent text-[15px] text-ink placeholder:text-muted focus:outline-none focus:border-accent transition-colors';

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-8">
        <Logo size={30} />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={db.settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-ink-2 hover:bg-subtle transition-colors"
        >
          {db.settings.theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </button>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 pb-12 pt-4 sm:px-8 lg:grid-cols-12 lg:gap-x-16 lg:gap-y-8 lg:pt-12 lg:items-start">
        {/* What it is, shown rather than described */}
        <section className="lg:col-span-7 lg:row-start-1" aria-labelledby="welcome-heading">
          <SkyHero slot="morning" corner>
          <div className="p-6 pb-24 sm:p-9 sm:pb-32">
          <h1 id="welcome-heading" className="font-display text-[34px] sm:text-[48px] leading-[1.05] font-extrabold max-w-[16ch]">
            Say what's on your mind. MindSpace sorts it out.
          </h1>
          <p className="mt-4 max-w-[48ch] text-[17px] font-semibold leading-relaxed opacity-85">
            One place to drop tasks, plans, ideas and notes, typed or spoken. AI splits them up and files them, and you approve before anything is saved.
          </p>
          </div>
          </SkyHero>
        </section>

        {/* Setup */}
        <section className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2" aria-labelledby="setup-heading">
          <div className="card p-5 sm:p-7">
            <h2 id="setup-heading" className="font-display text-[22px] font-extrabold text-ink">Get started</h2>

            <label htmlFor="welcome-name" className="mt-5 block text-[13px] font-semibold text-ink-2">
              Your name
            </label>
            <input
              id="welcome-name"
              type="text"
              value={nameInput}
              autoComplete="given-name"
              onChange={(e) => {
                setNameInput(e.target.value);
                if (nameError) setNameError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleEnterWorkspace();
                }
              }}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'welcome-name-error' : undefined}
              placeholder="What should we call you?"
              className={`mt-1.5 ${field}`}
            />
            {nameError && (
              <p id="welcome-name-error" className="mt-1.5 text-[13px] text-red-600 dark:text-red-400">
                {nameError}
              </p>
            )}

            <fieldset className="mt-5">
              <legend className="text-[13px] font-semibold text-ink-2">Start with</legend>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(
                  [
                    ['fresh', 'An empty space', 'Everything you add is yours.'],
                    ['sample', 'Example data', 'Try the tools on sample tasks.'],
                  ] as const
                ).map(([value, label, hint]) => (
                  <label
                    key={value}
                    className={`cursor-pointer rounded-lg border px-3 py-2.5 transition-colors ${
                      workspaceStarter === value ? 'border-accent bg-accent-soft' : 'border-hairline hover:bg-subtle'
                    }`}
                  >
                    <input
                      type="radio"
                      name="starter"
                      value={value}
                      checked={workspaceStarter === value}
                      onChange={() => setWorkspaceStarter(value)}
                      className="sr-only"
                    />
                    <span className={`block text-[15px] font-semibold ${workspaceStarter === value ? 'text-accent-ink' : 'text-ink'}`}>{label}</span>
                    <span className="block text-[13px] text-muted">{hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <button
              type="button"
              disabled={submitting}
              onClick={() => handleEnterWorkspace()}
              className="mt-6 w-full min-h-[52px] px-4 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-[16px] font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none transition-[background-color,transform,box-shadow] duration-150"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {cloudUser && cloudEmailVerified ? 'Open MindSpace' : 'Start using MindSpace'}
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>

            {/* Optional sync, out of the way until wanted */}
            <div className="mt-6 border-t border-hairline pt-4">
              <button
                type="button"
                onClick={() => setSyncOpen((o) => !o)}
                aria-expanded={syncOpen}
                aria-controls="welcome-sync"
                className="flex w-full min-h-[44px] items-center justify-between text-left"
              >
                <span>
                  <span className="block text-[15px] font-semibold text-ink">
                    {cloudUser ? 'Your account' : 'Use it on more than one device?'}
                  </span>
                  <span className="block text-[13px] text-muted">
                    {cloudUser ? cloudUser.email : 'Optional. Sign in or connect a Google Sheet.'}
                  </span>
                </span>
                <ChevronDown className={`w-5 h-5 shrink-0 text-muted transition-transform ${syncOpen ? 'rotate-180' : ''}`} />
              </button>

              {syncOpen && (
                <div id="welcome-sync" className="mt-3">
                  {!cloudUser && (
                    <div role="tablist" aria-label="Sync method" className="grid grid-cols-2 gap-1 rounded-lg bg-subtle p-1">
                      {(
                        [
                          ['cloud', 'Account'],
                          ['sheets', 'Google Sheet'],
                        ] as const
                      ).map(([tab, label]) => (
                        <button
                          key={tab}
                          type="button"
                          role="tab"
                          aria-selected={syncOptionTab === tab}
                          onClick={() => setSyncOptionTab(tab)}
                          className={`min-h-[38px] rounded-md text-[13px] font-semibold transition-colors ${
                            syncOptionTab === tab ? 'bg-surface text-ink' : 'text-muted hover:text-ink'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}

                  {!cloudUser && syncOptionTab === 'sheets' ? (
                    <div className="mt-3 space-y-3">
                      <p className="text-[13px] leading-relaxed text-ink-2">
                        Keep a copy in a spreadsheet in your own Google Drive, using a small Apps Script you deploy.
                      </p>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleEnterWorkspace('apps-script')}
                        className="w-full min-h-[44px] rounded-lg border border-hairline text-[14px] font-semibold text-ink hover:border-accent inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        Set up a Google Sheet
                      </button>
                    </div>
                  ) : !cloudUser ? (
                    <form onSubmit={handleCloudAuthSubmit} className="mt-3 space-y-2.5">
                      <input
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="Email"
                        autoComplete="email"
                        aria-label="Email"
                        className={field}
                      />
                      <input
                        type="password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Password (6 or more characters)"
                        aria-label="Password"
                        autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                        minLength={6}
                        className={field}
                      />
                      <button
                        type="submit"
                        disabled={cloudAuthLoading || isSyncing}
                        className="w-full min-h-[46px] rounded-lg bg-ink text-canvas hover:opacity-90 disabled:opacity-50 text-[14px] font-semibold inline-flex items-center justify-center gap-2"
                      >
                        {(cloudAuthLoading || isSyncing) && <Loader2 className="w-4 h-4 animate-spin" />}
                        {authMode === 'signup' ? 'Create account' : 'Sign in'}
                      </button>
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode((m) => (m === 'signup' ? 'signin' : 'signup'));
                            setLocalAuthNotice(null);
                          }}
                          className="min-h-[36px] font-semibold text-accent-ink hover:underline"
                        >
                          {authMode === 'signup' ? 'I already have an account' : 'Create a new account'}
                        </button>
                        {authMode === 'signin' && emailInput.trim() && (
                          <button
                            type="button"
                            disabled={cloudAuthLoading}
                            onClick={() => sendCloudPasswordReset(emailInput)}
                            className="min-h-[36px] font-semibold text-accent-ink hover:underline"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      {(localAuthNotice || cloudAuthError) && (
                        <p role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-[13px] leading-relaxed text-red-700 dark:text-red-300">
                          {localAuthNotice || cloudAuthError}
                        </p>
                      )}
                    </form>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span className="truncate text-[15px] font-medium text-ink">{cloudUser.displayName || 'Signed in'}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => signOutGoogleAccount()}
                          className="min-h-[36px] shrink-0 inline-flex items-center gap-1 px-2 text-[13px] font-medium text-muted hover:text-ink"
                        >
                          <LogOut className="w-3.5 h-3.5" /> Sign out
                        </button>
                      </div>
                      {!cloudEmailVerified ? (
                        <div className="space-y-2">
                          <p className="text-[13px] leading-relaxed text-ink-2">
                            We sent a verification link to your inbox. You can start now; sync turns on once you verify.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={cloudAuthLoading}
                              onClick={() => checkCloudVerification()}
                              className="min-h-[40px] px-3 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                            >
                              <MailCheck className="w-4 h-4" />
                              I've verified
                            </button>
                            <button
                              type="button"
                              disabled={cloudAuthLoading}
                              onClick={() => resendCloudVerification()}
                              className="min-h-[40px] px-2 text-[13px] font-semibold text-accent-ink hover:underline"
                            >
                              Resend email
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isSyncing}
                          onClick={async () => {
                            const loaded = await pullFromCloud(false).catch(() => false);
                            if (loaded) navigateTo('home');
                          }}
                          className="w-full min-h-[44px] rounded-lg border border-hairline text-[14px] font-semibold text-ink hover:border-accent"
                        >
                          {isSyncing ? 'Checking your backup…' : 'Load my saved data'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
        <section className="lg:col-span-7 lg:row-start-2" aria-label="Example">
          <figure className="card max-w-xl overflow-hidden">
            <div className="px-4 pt-4 pb-3">
              <figcaption className="text-[13px] font-bold text-muted">Example capture · {formatReadableDate(new Date())}</figcaption>
              <p className="mt-1.5 text-[15px] leading-relaxed text-ink">{EXAMPLE_CAPTURE}</p>
            </div>
            <div className="border-t border-hairline bg-subtle/60 px-4 py-2 text-[13px] font-bold text-muted">Becomes</div>
            <ul className="divide-y divide-hairline border-t border-hairline">
              {EXAMPLE_RESULT.map((item) => (
                <li key={item.title} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-medium text-ink">{item.title}</span>
                    <span className="text-[13px] text-muted">{item.kind}</span>
                  </span>
                  <span className="shrink-0 text-[13px] tabular-nums text-ink-2">{item.when}</span>
                </li>
              ))}
            </ul>
          </figure>

          <p className="mt-4 text-[13px] text-muted">Works offline. Your data stays on this device unless you turn on sync.</p>
        </section>

      </main>
    </div>
  );
};

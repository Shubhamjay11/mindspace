import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Loader2, Mail, MailCheck, Moon, Sun } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Logo } from '../ui/Logo';
import { SkyHero } from '../ui/SkyHero';
import { GoogleSignInButton } from '../ui/GoogleSignInButton';

type Step = 'start' | 'email' | 'verify' | 'name';
type EmailMode = 'signup' | 'signin';

const field =
  'w-full min-h-[52px] px-4 rounded-2xl bg-subtle border-2 border-transparent text-[16px] font-semibold text-ink placeholder:text-muted placeholder:font-semibold focus:outline-none focus:border-accent transition-colors';
const primaryBtn =
  'w-full min-h-[52px] px-5 rounded-2xl bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-[16px] font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_3px_0_var(--accent-ink)] active:translate-y-[2px] active:shadow-none transition-[background-color,transform,box-shadow] duration-150';
const textBtn = 'min-h-[44px] px-1 text-[15px] font-bold text-accent-ink hover:underline underline-offset-4';

export const WelcomeAuthScreen: React.FC = () => {
  const {
    db,
    cloudUser,
    cloudEmailVerified,
    cloudAuthLoading,
    cloudAuthError,
    googleAuthLoading,
    isSyncing,
    signInWithGoogleAccount,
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
  } = useApp();

  // Someone who signed in but didn't finish setup lands back where they left off.
  const [step, setStep] = useState<Step>(() => (cloudUser ? (cloudUser.emailVerified ? 'name' : 'verify') : 'start'));
  const [mode, setMode] = useState<EmailMode>('signup');
  const [guest, setGuest] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [starter, setStarter] = useState<'fresh' | 'sample'>('fresh');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Move focus to each step's heading so keyboard and screen-reader users know where they are.
  useEffect(() => {
    if (step !== 'start') headingRef.current?.focus();
    setError(null);
  }, [step]);

  useEffect(() => {
    if (!name && cloudUser?.displayName) setName(cloudUser.displayName.split(' ')[0]);
  }, [cloudUser, name]);

  const go = (next: Step) => {
    setNotice(null);
    setStep(next);
  };

  // A returning account with saved data goes straight in; a new one picks a name first.
  const afterVerifiedSignIn = async () => {
    const loaded = await pullFromCloud(true).catch(() => false);
    if (!loaded) go('name');
  };

  const continueWithGoogle = async () => {
    setError(null);
    const user = await signInWithGoogleAccount({ basic: true });
    if (!user) return;
    setGuest(false);
    if (user.displayName) setName(user.displayName.split(' ')[0]);
    setBusy(true);
    try {
      await afterVerifiedSignIn();
    } finally {
      setBusy(false);
    }
  };

  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return setError('Enter a valid email address, like you@example.com.');
    if (password.length < 6) return setError('Use at least 6 characters for your password.');
    setBusy(true);
    try {
      if (mode === 'signup') {
        const user = await signUpCloudAccount(cleanEmail, password, name.trim() || cleanEmail.split('@')[0]);
        if (user) go('verify');
      } else {
        const user = await signInCloudAccount(cleanEmail, password);
        if (!user) return;
        if (user.displayName) setName(user.displayName.split(' ')[0]);
        if (user.emailVerified) await afterVerifiedSignIn();
        else go('verify');
      }
    } finally {
      setBusy(false);
    }
  };

  const checkVerified = async () => {
    setBusy(true);
    try {
      if (await checkCloudVerification()) await afterVerifiedSignIn();
    } finally {
      setBusy(false);
    }
  };

  const finish = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return setError('Add a name so MindSpace knows what to call you.');
    setBusy(true);
    try {
      const patch = {
        userName: cleanName,
        onboardingCompleted: true,
        ...(cloudUser && cloudEmailVerified ? { storageMode: 'cloud' as const } : {}),
      };
      if (starter === 'fresh') await startFreshWorkspace(patch, true);
      else await updateSettings(patch);
    } finally {
      setBusy(false);
    }
  };

  const startOver = async () => {
    if (cloudUser) await signOutGoogleAccount();
    setPassword('');
    setGuest(false);
    go('start');
  };

  const authError = error || cloudAuthError;
  const working = busy || cloudAuthLoading || googleAuthLoading || isSyncing;

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-8 sm:py-4">
        <Logo size={30} />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={db.settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-ink-2 hover:bg-subtle transition-colors"
        >
          {db.settings.theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 pb-12 pt-1 sm:px-8 lg:grid-cols-12 lg:gap-x-14 lg:pt-8">
        {/* The promise, in the app's own sky */}
        <section className="lg:col-span-7" aria-labelledby="welcome-heading">
          <SkyHero slot="morning" corner>
            <div className="p-6 pb-36 sm:p-9 sm:pb-40">
              <h1 id="welcome-heading" className="font-display text-[32px] sm:text-[48px] leading-[1.05] font-extrabold max-w-[14ch] text-balance">
                Say it once. It's sorted.
              </h1>
              <p className="mt-3 sm:mt-4 max-w-[42ch] text-[16px] sm:text-[17px] font-semibold leading-relaxed opacity-85">
                Type or speak anything. MindSpace suggests where each thought goes, and you approve it.
              </p>
            </div>
          </SkyHero>
          <ExampleCapture className="mt-6 hidden lg:block" />
        </section>

        {/* Account */}
        <section className="lg:col-span-5 lg:col-start-8" aria-live="polite">
          <div className="card p-5 sm:p-7 lg:sticky lg:top-6">
            {step === 'start' && (
              <div className="ms-step">
                <h2 className="font-display text-[24px] font-extrabold text-ink">Create your account</h2>
                <p className="mt-1 text-[15px] text-ink-2">So your notes follow you to every device, and AI can sort them.</p>

                <div className="mt-6 space-y-3">
                  <GoogleSignInButton
                    onClick={continueWithGoogle}
                    loading={googleAuthLoading || (busy && !email)}
                    label="Continue with Google"
                    className="!w-full !max-w-none !h-[52px] !rounded-2xl !border-2 !border-hairline !text-[16px] gsi-bold"
                  />
                  <div className="flex items-center gap-3 py-1" aria-hidden="true">
                    <span className="h-px flex-1 bg-hairline" />
                    <span className="text-[13px] font-bold text-muted">or</span>
                    <span className="h-px flex-1 bg-hairline" />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      go('email');
                    }}
                    className="w-full min-h-[52px] rounded-2xl border-2 border-hairline bg-surface text-[16px] font-extrabold text-ink hover:border-accent hover:text-accent-ink inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Mail className="w-5 h-5" /> Continue with email
                  </button>
                </div>

                {authError && <ErrorLine text={authError} />}

                <p className="mt-6 text-center text-[15px] text-ink-2">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      go('email');
                    }}
                    className={textBtn}
                  >
                    Sign in
                  </button>
                </p>

                <div className="mt-5 border-t border-hairline pt-4 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setGuest(true);
                      setStarter('sample');
                      go('name');
                    }}
                    className="min-h-[44px] text-[14px] font-bold text-muted hover:text-ink underline-offset-4 hover:underline"
                  >
                    Look around first, without an account
                  </button>
                </div>
              </div>
            )}

            {step === 'email' && (
              <form onSubmit={submitEmail} noValidate className="ms-step">
                <BackButton onClick={() => go('start')} />
                <h2 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-[24px] font-extrabold text-ink outline-none">
                  {mode === 'signup' ? 'Sign up with email' : 'Welcome back'}
                </h2>
                <p className="mt-1 text-[15px] text-ink-2">
                  {mode === 'signup' ? "We'll send a link to confirm it's you." : 'Sign in to pick up where you left off.'}
                </p>

                <div className="mt-5 space-y-4">
                  {mode === 'signup' && (
                    <Field label="Your first name" htmlFor="su-name">
                      <input id="su-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" placeholder="What should we call you?" className={field} />
                    </Field>
                  )}
                  <Field label="Email" htmlFor="su-email">
                    <input
                      id="su-email"
                      type="email"
                      inputMode="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      placeholder="you@example.com"
                      className={field}
                    />
                  </Field>
                  <Field label="Password" htmlFor="su-password" hint={mode === 'signup' ? 'At least 6 characters.' : undefined}>
                    <div className="relative">
                      <input
                        id="su-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        className={`${field} pr-14`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-muted hover:text-ink"
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </Field>
                </div>

                {authError && <ErrorLine text={authError} />}
                {notice && <p className="mt-3 rounded-2xl bg-health-soft px-4 py-3 text-[14px] font-semibold text-health-ink">{notice}</p>}

                <button type="submit" disabled={working} className={`mt-6 ${primaryBtn}`}>
                  {working && <Loader2 className="w-5 h-5 animate-spin" />}
                  {mode === 'signup' ? 'Create account' : 'Sign in'}
                </button>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[15px] text-ink-2">
                  <span>
                    {mode === 'signup' ? 'Have an account?' : 'New here?'}{' '}
                    <button type="button" onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')} className={textBtn}>
                      {mode === 'signup' ? 'Sign in' : 'Create one'}
                    </button>
                  </span>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      disabled={working}
                      onClick={async () => {
                        if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter your email above first, then tap Forgot password.');
                        if (await sendCloudPasswordReset(email)) setNotice(`We sent a reset link to ${email.trim()}.`);
                      }}
                      className={textBtn}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
              </form>
            )}

            {step === 'verify' && (
              <div className="ms-step">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-mood-soft text-mood-ink">
                  <MailCheck className="w-7 h-7" />
                </span>
                <h2 ref={headingRef} tabIndex={-1} className="mt-4 font-display text-[24px] font-extrabold text-ink outline-none">
                  Check your inbox
                </h2>
                <p className="mt-1 text-[15px] text-ink-2">
                  We sent a link to <b className="font-extrabold text-ink break-all">{cloudUser?.email || email}</b>. Open it, then come back here.
                </p>

                {authError && <ErrorLine text={authError} />}

                <button type="button" onClick={checkVerified} disabled={working} className={`mt-6 ${primaryBtn}`}>
                  {working ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
                  I've confirmed my email
                </button>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button type="button" onClick={() => resendCloudVerification()} disabled={working} className={textBtn}>
                    Send the link again
                  </button>
                  <button type="button" onClick={startOver} className={textBtn}>
                    Use a different email
                  </button>
                </div>
                <p className="mt-5 rounded-2xl bg-subtle px-4 py-3 text-[14px] text-ink-2">
                  Not there? Check spam. You can also{' '}
                  <button type="button" onClick={() => go('name')} className="font-bold text-accent-ink hover:underline underline-offset-4">
                    continue for now
                  </button>
                  ; sync and AI turn on once you confirm.
                </p>
              </div>
            )}

            {step === 'name' && (
              <form onSubmit={finish} className="ms-step">
                {(guest || !cloudUser) && <BackButton onClick={startOver} />}
                <h2 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-[24px] font-extrabold text-ink outline-none">
                  {cloudUser ? "You're in. One last thing." : 'Have a look around'}
                </h2>
                <p className="mt-1 text-[15px] text-ink-2">
                  {cloudUser ? cloudUser.email : 'Everything stays on this device. Create an account later in Settings to sync and use AI.'}
                </p>

                <div className="mt-5">
                  <Field label="What should we call you?" htmlFor="ob-name">
                    <input
                      id="ob-name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (error) setError(null);
                      }}
                      autoComplete="given-name"
                      placeholder="Your first name"
                      aria-invalid={Boolean(error)}
                      className={field}
                    />
                  </Field>
                </div>

                <fieldset className="mt-5">
                  <legend className="text-[14px] font-bold text-ink-2">Start with</legend>
                  <div className="mt-2 grid grid-cols-2 gap-2.5">
                    {(
                      [
                        ['fresh', 'A clean slate', 'Only what you add.'],
                        ['sample', 'Example data', 'See it full of life.'],
                      ] as const
                    ).map(([value, label, hint]) => {
                      const on = starter === value;
                      return (
                        <label
                          key={value}
                          className={`relative cursor-pointer rounded-[20px] border-2 px-4 py-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/50 ${
                            on ? 'border-accent bg-accent-soft' : 'border-hairline hover:bg-subtle'
                          }`}
                        >
                          <input type="radio" name="starter" value={value} checked={on} onChange={() => setStarter(value)} className="sr-only" />
                          <span className={`block pr-6 text-[15px] font-extrabold ${on ? 'text-accent-ink' : 'text-ink'}`}>{label}</span>
                          <span className="block text-[13px] font-semibold text-muted">{hint}</span>
                          {on && (
                            <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white">
                              <Check className="w-3 h-3" strokeWidth={4} />
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                {error && <ErrorLine text={error} />}

                <button type="submit" disabled={working} className={`mt-6 ${primaryBtn}`}>
                  {working && <Loader2 className="w-5 h-5 animate-spin" />}
                  Open MindSpace
                  {!working && <ArrowRight className="w-5 h-5" />}
                </button>
              </form>
            )}
          </div>
        </section>

        <ExampleCapture className="lg:hidden" />
      </main>
    </div>
  );
};

const Field: React.FC<{ label: string; htmlFor: string; hint?: string; children: React.ReactNode }> = ({ label, htmlFor, hint, children }) => (
  <div>
    <label htmlFor={htmlFor} className="block text-[14px] font-bold text-ink-2">
      {label}
    </label>
    <div className="mt-1.5">{children}</div>
    {hint && <p className="mt-1.5 text-[13px] font-semibold text-muted">{hint}</p>}
  </div>
);

const BackButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" onClick={onClick} className="-ml-2 min-h-[44px] px-2 rounded-xl text-[14px] font-bold text-ink-2 hover:bg-subtle inline-flex items-center gap-1.5">
    <ArrowLeft className="w-4 h-4" /> Back
  </button>
);

const ErrorLine: React.FC<{ text: string }> = ({ text }) => (
  <p role="alert" className="mt-4 rounded-2xl bg-goals-soft px-4 py-3 text-[14px] font-semibold leading-relaxed text-goals-ink">
    {text}
  </p>
);

/* What MindSpace does, shown rather than described: one sentence in, suggestions to approve. */
const ExampleCapture: React.FC<{ className?: string }> = ({ className = '' }) => (
  <figure className={`card p-5 sm:p-6 ${className}`} aria-label="Example: what happens when you capture a thought">
    <figcaption className="text-[13px] font-extrabold text-muted">You say</figcaption>
    <p className="mt-2 w-fit max-w-full rounded-[20px] rounded-tl-md bg-accent px-4 py-3 text-[15px] font-bold leading-relaxed text-white">
      I finished the ILP dashboard. Went to the gym. Remind me to call mom on Sunday.
    </p>
    <p className="mt-5 text-[13px] font-extrabold text-muted">MindSpace suggests</p>
    <ul className="mt-2 space-y-2.5">
      {[
        { tone: 'bg-health-soft text-health-ink', kind: 'Mark done', text: 'Finish the ILP dashboard' },
        { tone: 'bg-health-soft text-health-ink', kind: 'Habit tick', text: 'Gym' },
        { tone: 'bg-tasks-soft text-tasks-ink', kind: 'Reminder · Sun', text: 'Call mom' },
      ].map((s, i) => (
        <li
          key={s.text}
          className="ms-deal flex items-center gap-3 rounded-[18px] bg-subtle px-3.5 py-2.5"
          style={{ '--deal-delay': `${250 + i * 140}ms` } as React.CSSProperties}
        >
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-extrabold ${s.tone}`}>{s.kind}</span>
          <span className="flex-1 min-w-0 truncate text-[15px] font-bold text-ink">{s.text}</span>
          <span className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-surface px-2.5 py-1.5 text-[13px] font-extrabold text-accent-ink shadow-[var(--shadow-card)]">
            <Check className="w-3.5 h-3.5" strokeWidth={3} />
            <span className="hidden sm:inline">Approve</span>
          </span>
        </li>
      ))}
    </ul>
    <p className="mt-4 text-[14px] font-semibold text-ink-2">Nothing is saved until you approve it.</p>
  </figure>
);

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  FileSpreadsheet,
  Loader2,
  LogOut,
  MailCheck,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface OnboardingSlide {
  id: string;
  stepLabel: string;
  title: string;
  description: string;
  highlights: string[];
  icon: React.FC<{ className?: string }>;
}

const ONBOARDING_SLIDES: OnboardingSlide[] = [
  {
    id: 'capture',
    stepLabel: 'Capture',
    title: 'Empty your mind without sorting first',
    description:
      'Drop scattered tasks, reminders, half-formed ideas, links, or voice notes into one calm Brain Dump canvas. Drafts auto-save as you type, even offline.',
    highlights: ['Voice or text input', 'Attach URLs & files', 'Offline draft protection'],
    icon: Brain,
  },
  {
    id: 'organise',
    stepLabel: 'AI Organise',
    title: 'AI sorts the mess—with your approval',
    description:
      'Turn one Brain Dump into structured Tasks, Reminders, Notes, Ideas, Learning, and Project Info. You review every item before anything is saved.',
    highlights: ['Confirmed facts vs. AI suggestions', 'Duplicate task detection', 'Never guesses unstated due dates'],
    icon: Sparkles,
  },
  {
    id: 'focus',
    stepLabel: 'Focus',
    title: 'Three priorities, linked projects, gentle reviews',
    description:
      'Keep Today’s Focus calm with three priority tasks, promote promising Ideas straight into Projects, and wrap up with AI-assisted Daily and Weekly Reviews.',
    highlights: ['Today’s Focus limit of 3', 'Ideas to Tasks or Projects', 'Daily Planner & Reviews'],
    icon: CalendarCheck2,
  },
  {
    id: 'privacy',
    stepLabel: 'Sync',
    title: 'Private on your device, ready to sync anywhere',
    description:
      'Start immediately on your device with zero login required. Create a free MindSpace Cloud Account for multi-device sync, connect your own Google Sheet, or export JSON/CSV anytime.',
    highlights: ['Works offline immediately', 'Cloud Firestore or Google Sheets', 'Full JSON & CSV export'],
    icon: ShieldCheck,
  },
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

  // Cloud / Sheets optional sync tab
  const [syncOptionTab, setSyncOptionTab] = useState<'cloud' | 'sheets'>('cloud');
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [localAuthNotice, setLocalAuthNotice] = useState<string | null>(null);

  // Onboarding carousel state
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [mobileStage, setMobileStage] = useState<'tour' | 'setup'>('tour');
  const touchStartXRef = useRef<number | null>(null);

  const activeSlide = ONBOARDING_SLIDES[activeSlideIndex];
  const isFirstSlide = activeSlideIndex === 0;
  const isLastSlide = activeSlideIndex === ONBOARDING_SLIDES.length - 1;

  useEffect(() => {
    if (cloudUser?.displayName && !nameInput.trim()) {
      setNameInput(cloudUser.displayName);
      setNameError(null);
    }
  }, [cloudUser, nameInput]);

  const handleEnterWorkspace = async (
    targetSection?: 'cloud-sync' | 'google-sheets' | 'apps-script'
  ) => {
    const cleanName =
      nameInput.trim() ||
      cloudUser?.displayName?.trim() ||
      cloudUser?.email?.split('@')[0] ||
      '';
    if (!cleanName) {
      setNameError('Please enter your name so MindSpace knows how to greet you.');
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
      if (targetSection) {
        navigateTo('settings', { focusSection: targetSection });
      } else {
        navigateTo('home');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloudAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalAuthNotice(null);
    if (!emailInput.trim() || !passwordInput) {
      setLocalAuthNotice('Enter both an email address and a password.');
      return;
    }
    if (authMode === 'signup') {
      const displayName = nameInput.trim() || emailInput.trim().split('@')[0] || 'MindSpace User';
      const user = await signUpCloudAccount(emailInput, passwordInput, displayName);
      if (user && !nameInput.trim()) {
        setNameInput(displayName);
      }
    } else {
      const user = await signInCloudAccount(emailInput, passwordInput);
      if (user) {
        if (!nameInput.trim()) {
          setNameInput(user.displayName || user.email?.split('@')[0] || 'MindSpace User');
        }
        if (user.emailVerified) {
          const loaded = await pullFromCloud(true).catch(() => false);
          if (loaded) {
            navigateTo('home');
          }
        }
      }
    }
  };

  const goToNextSlide = () => {
    if (!isLastSlide) {
      setActiveSlideIndex((idx) => idx + 1);
    }
  };

  const restartTour = () => {
    setActiveSlideIndex(0);
  };

  const goToPrevSlide = () => {
    if (!isFirstSlide) {
      setActiveSlideIndex((idx) => idx - 1);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 40) return;
    if (delta < 0 && !isLastSlide) {
      setActiveSlideIndex((idx) => idx + 1);
    } else if (delta > 0 && !isFirstSlide) {
      setActiveSlideIndex((idx) => idx - 1);
    }
  };

  const ActiveIcon = activeSlide.icon;

  return (
    <div className="min-h-dvh bg-[#FAF9F6] dark:bg-[#121316] text-zinc-900 dark:text-zinc-100 flex flex-col justify-between p-4 sm:p-6 md:p-8">
      {/* Top Bar */}
      <header className="flex items-center justify-between max-w-5xl w-full mx-auto pt-1">
        <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
          MindSpace
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {mobileStage === 'tour' && (
            <button
              type="button"
              onClick={() => setMobileStage('setup')}
              className="lg:hidden min-h-[44px] px-3 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              Skip tour
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
          >
            {db.settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Content: Interactive Feature Carousel + Workspace Setup */}
      <main className="max-w-5xl w-full mx-auto my-6 md:my-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left / Mobile Step 1: Multi-Step Feature Carousel */}
          <section
            aria-label="MindSpace feature tour"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') goToNextSlide();
              if (e.key === 'ArrowLeft') goToPrevSlide();
            }}
            tabIndex={0}
            className={`lg:col-span-7 rounded-3xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-6 sm:p-8 flex flex-col justify-between gap-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFC] ${
              mobileStage === 'tour' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {/* Carousel Top: Step selector + tabular counter */}
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36]">
                  {ONBOARDING_SLIDES.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setActiveSlideIndex(idx)}
                      className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        idx === activeSlideIndex
                          ? 'bg-white dark:bg-[#1A1C21] text-zinc-900 dark:text-zinc-100 shadow-sm'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      {slide.stepLabel}
                    </button>
                  ))}
                </div>
                <span className="font-mono-tabular text-xs font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                  0{activeSlideIndex + 1} / 0{ONBOARDING_SLIDES.length}
                </span>
              </div>

              {/* Slide Copy */}
              <div className="space-y-2.5 pt-1">
                <div className="w-10 h-10 rounded-xl bg-[#F2EEFF] dark:bg-[#7C5CFC]/20 text-[#5B3CE0] dark:text-[#C4B5FD] flex items-center justify-center">
                  <ActiveIcon className="w-5 h-5" />
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 text-balance">
                  {activeSlide.title}
                </h2>
                <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-[62ch]">
                  {activeSlide.description}
                </p>
              </div>

              {/* Contextual Interactive Preview Surface */}
              <div className="rounded-2xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] p-4 sm:p-5 space-y-3">
                {activeSlide.id === 'capture' && (
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Brain Dump · Auto-saved on device
                    </p>
                    <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
                      “Call the dentist tomorrow at 9:30am, trim Q4 roadmap scope before Friday, and read calmtech.com this weekend.”
                    </p>
                    <div className="pt-2 border-t border-[#E6E3DC] dark:border-[#2A2D36] flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                      <span>Voice · Links · Attachments</span>
                      <span className="font-medium text-[#5B3CE0] dark:text-[#C4B5FD]">Ready for AI</span>
                    </div>
                  </div>
                )}

                {activeSlide.id === 'organise' && (
                  <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36] text-xs sm:text-sm">
                    <div className="pb-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          Trim Q4 roadmap scope
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Task · High Priority · MindSpace Launch
                        </p>
                      </div>
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 shrink-0">
                        <Check className="w-3.5 h-3.5" /> Confirmed
                      </span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          Call the dentist
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Reminder · Tomorrow 09:30 · Fact-checked
                        </p>
                      </div>
                      <span className="text-xs font-medium text-[#5B3CE0] dark:text-[#C4B5FD] shrink-0">
                        Review
                      </span>
                    </div>
                    <div className="pt-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          Calm Technology article
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Learning · Saved under Notes
                        </p>
                      </div>
                      <span className="text-xs font-medium text-[#5B3CE0] dark:text-[#C4B5FD] shrink-0">
                        Review
                      </span>
                    </div>
                  </div>
                )}

                {activeSlide.id === 'focus' && (
                  <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36] text-xs sm:text-sm">
                    <div className="pb-2.5 flex items-center justify-between gap-3">
                      <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        1. Trim Q4 roadmap priorities
                      </span>
                      <span className="font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                        30m · High
                      </span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        2. Promote “Commute Voice Mode” idea to Project
                      </span>
                      <span className="font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                        Project
                      </span>
                    </div>
                    <div className="pt-2.5 flex items-center justify-between gap-3">
                      <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        3. Complete 3-minute Daily Review
                      </span>
                      <span className="font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                        Evening
                      </span>
                    </div>
                  </div>
                )}

                {activeSlide.id === 'privacy' && (
                  <div className="divide-y divide-[#E6E3DC] dark:divide-[#2A2D36] text-xs sm:text-sm">
                    <div className="pb-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">
                          Instant Local Device Mode
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Open to everyone immediately · Offline-ready
                        </p>
                      </div>
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                        Ready now
                      </span>
                    </div>
                    <div className="pt-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">
                          Cloud Account or Google Sheets
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Multi-device Cloud Sync or Apps Script Sheets anytime
                        </p>
                      </div>
                      <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                        Optional
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                {activeSlide.highlights.map((item, idx) => (
                  <React.Fragment key={item}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span>{item}</span>
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Carousel Footer Controls */}
            <div className="pt-4 border-t border-[#E6E3DC] dark:border-[#2A2D36] flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={isFirstSlide}
                onClick={goToPrevSlide}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>

              <div className="flex items-center gap-1.5" aria-label="Slide progress">
                {ONBOARDING_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    aria-label={`Go to step ${idx + 1}: ${slide.stepLabel}`}
                    onClick={() => setActiveSlideIndex(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === activeSlideIndex
                        ? 'w-6 bg-[#7C5CFC]'
                        : 'w-2 bg-zinc-300 dark:bg-zinc-700 hover:bg-zinc-400 dark:hover:bg-zinc-500'
                    }`}
                  />
                ))}
              </div>

              {!isLastSlide ? (
                <button
                  type="button"
                  onClick={goToNextSlide}
                  className="min-h-[44px] px-4 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-opacity"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setMobileStage('setup')}
                    className="lg:hidden min-h-[44px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    Get Started
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={restartTour}
                    className="hidden lg:inline-flex min-h-[44px] px-4 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 text-xs font-medium items-center gap-1.5 whitespace-nowrap shrink-0 transition-opacity"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restart Tour
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Right / Mobile Step 2: Setup Card */}
          <section
            aria-label="Set up your workspace"
            className={`lg:col-span-5 rounded-3xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-6 sm:p-8 flex flex-col justify-between space-y-6 ${
              mobileStage === 'setup' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="space-y-5">
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setMobileStage('tour')}
                  className="lg:hidden min-h-[36px] -ml-1 px-1 text-xs font-medium text-[#7C5CFC] inline-flex items-center gap-1 mb-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to feature tour
                </button>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 text-balance">
                  Welcome to MindSpace
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Open to everyone—start privately on this device right away, or connect a Cloud Account to sync across devices.
                </p>
              </div>

              {/* Step 1: Name */}
              <div className="space-y-1.5">
                <label htmlFor="welcome-name" className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  What should we call you?
                </label>
                <input
                  id="welcome-name"
                  type="text"
                  value={nameInput}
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
                  placeholder="Enter your name"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-[#7C5CFC]"
                />
                {nameError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{nameError}</p>
                )}
              </div>

              {/* Step 2: Workspace Starting State */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  How would you like to start?
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36]">
                  <button
                    type="button"
                    onClick={() => setWorkspaceStarter('fresh')}
                    className={`min-h-[42px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      workspaceStarter === 'fresh'
                        ? 'bg-white dark:bg-[#1A1C21] text-zinc-900 dark:text-zinc-100 shadow-sm'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Clean slate
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceStarter('sample')}
                    className={`min-h-[42px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      workspaceStarter === 'sample'
                        ? 'bg-white dark:bg-[#1A1C21] text-zinc-900 dark:text-zinc-100 shadow-sm'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Explore sample data
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {workspaceStarter === 'fresh'
                    ? 'Starts empty so every task, note, and project is yours from day one.'
                    : 'Pre-loads example tasks, projects, and notes so you can test the AI tools right away.'}
                </p>
              </div>

              {/* Primary Enter Action */}
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleEnterWorkspace()}
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {cloudUser && cloudEmailVerified ? 'Open MindSpace (Cloud Ready)' : 'Start Using MindSpace'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Optional Step 3: Cloud Sync (Open to Everyone) */}
            <div className="pt-4 border-t border-[#E6E3DC] dark:border-[#2A2D36] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-[#7C5CFC]" />
                  Optional: Multi-Device Sync
                </p>
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36]">
                  <button
                    type="button"
                    onClick={() => setSyncOptionTab('cloud')}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      syncOptionTab === 'cloud'
                        ? 'bg-white dark:bg-[#1A1C21] text-zinc-900 dark:text-zinc-100 shadow-sm'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Cloud Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyncOptionTab('sheets')}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      syncOptionTab === 'sheets'
                        ? 'bg-white dark:bg-[#1A1C21] text-zinc-900 dark:text-zinc-100 shadow-sm'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Google Sheet
                  </button>
                </div>
              </div>

              {syncOptionTab === 'sheets' ? (
                <div className="p-3.5 rounded-2xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] space-y-2.5">
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    Connect <strong>any Gmail account</strong> to your own spreadsheet using our Apps Script Web App URL—no Google verification limits.
                  </p>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleEnterWorkspace('apps-script')}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E3DC] dark:border-[#2A2D36] bg-white dark:bg-[#1A1C21] hover:border-[#7C5CFC] text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#7C5CFC]" />
                    Open &amp; Connect Apps Script Sheet
                  </button>
                </div>
              ) : !cloudUser ? (
                <form onSubmit={handleCloudAuthSubmit} className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {authMode === 'signup' ? 'Create a free cloud account' : 'Sign in to your cloud account'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode((m) => (m === 'signup' ? 'signin' : 'signup'));
                        setLocalAuthNotice(null);
                      }}
                      className="font-medium text-[#7C5CFC] hover:underline whitespace-nowrap"
                    >
                      {authMode === 'signup' ? 'Already have an account?' : 'Create new account'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="Email address"
                      autoComplete="email"
                      className="min-h-[42px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs min-w-0"
                    />
                    <input
                      type="password"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Password (6+ chars)"
                      autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                      minLength={6}
                      className="min-h-[42px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121316] border border-[#E6E3DC] dark:border-[#2A2D36] text-xs min-w-0"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="submit"
                      disabled={cloudAuthLoading || isSyncing}
                      className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-50 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      {(cloudAuthLoading || isSyncing) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {authMode === 'signup' ? 'Create Cloud Account' : 'Sign In & Sync'}
                    </button>
                    {authMode === 'signin' && emailInput.trim() && (
                      <button
                        type="button"
                        disabled={cloudAuthLoading}
                        onClick={() => sendCloudPasswordReset(emailInput)}
                        className="min-h-[42px] px-2.5 text-[11px] font-medium text-[#7C5CFC] hover:underline whitespace-nowrap"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {(localAuthNotice || cloudAuthError) && (
                    <p className="text-[11px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl px-3 py-2 leading-relaxed">
                      {localAuthNotice || cloudAuthError}
                    </p>
                  )}
                </form>
              ) : (
                <div className="p-3.5 rounded-2xl bg-[#F2EEFF]/60 dark:bg-[#7C5CFC]/15 border border-[#7C5CFC]/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {cloudUser.displayName || 'MindSpace Account'}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {cloudUser.email}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => signOutGoogleAccount()}
                      className="min-h-[34px] px-2.5 rounded-lg text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 inline-flex items-center gap-1 shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign out
                    </button>
                  </div>

                  {!cloudEmailVerified ? (
                    <div className="pt-2 border-t border-[#7C5CFC]/20 space-y-2">
                      <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                        Verification link sent to your inbox. Enter MindSpace anytime now—verify your email when ready to unlock Cloud Sync.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={cloudAuthLoading}
                          onClick={() => checkCloudVerification()}
                          className="min-h-[34px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-[11px] font-medium inline-flex items-center gap-1.5"
                        >
                          <MailCheck className="w-3.5 h-3.5" />
                          I&apos;ve Verified
                        </button>
                        <button
                          type="button"
                          disabled={cloudAuthLoading}
                          onClick={() => resendCloudVerification()}
                          className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium text-[#5B3CE0] dark:text-[#C4B5FD] hover:underline"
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
                      className="w-full min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] text-[11px] font-medium text-zinc-800 dark:text-zinc-100 hover:border-[#7C5CFC]"
                    >
                      {isSyncing ? 'Checking Cloud Backup...' : 'Load Existing Cloud Backup'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center pb-1">
        <p className="text-[11px] text-zinc-400">
          Your thoughts and tasks remain saved on this device even when offline.
        </p>
      </footer>
    </div>
  );
};


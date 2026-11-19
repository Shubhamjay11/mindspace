import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { HomeDashboard } from './components/screens/HomeDashboard';
import { BrainDumpScreen } from './components/screens/BrainDumpScreen';
import { AIOrganisationReview } from './components/screens/AIOrganisationReview';
import { TaskManagerScreen } from './components/screens/TaskManagerScreen';
import { NotesIdeasScreen } from './components/screens/NotesIdeasScreen';
import { ProjectsScreen } from './components/screens/ProjectsScreen';
import { AICompanionScreen } from './components/screens/AICompanionScreen';
import { ReviewsScreen } from './components/screens/ReviewsScreen';
import { GlobalSearchScreen } from './components/screens/GlobalSearchScreen';
import { SettingsScreen } from './components/screens/SettingsScreen';
import { WelcomeAuthScreen } from './components/screens/WelcomeAuthScreen';
import { JournalScreen } from './components/screens/JournalScreen';
import { JourneyMapScreen } from './components/screens/JourneyMapScreen';
import { PlannedScreen } from './components/screens/PlannedScreen';
import { MyDayScreen } from './components/screens/MyDayScreen';
import { ScreenHeader, hasScreenHeader } from './components/ui/ScreenHeader';
import { ErrorBoundary } from './components/ui/ErrorBoundary';

const ScreenRouter: React.FC = () => {
  const { screen } = useApp();
  return (
    <>
      {hasScreenHeader(screen) && <ScreenHeader screen={screen} />}
      <ScreenBody />
    </>
  );
};

const ScreenBody: React.FC = () => {
  const { screen } = useApp();

  switch (screen) {
    case 'home':
      return <HomeDashboard />;
    case 'my-day':
      return <MyDayScreen />;
    case 'goals':
    case 'insights':
      return <PlannedScreen key={screen} id={screen} />;
    case 'brain-dump':
      return <BrainDumpScreen />;
    case 'ai-organise':
      return <AIOrganisationReview />;
    case 'tasks':
      return <TaskManagerScreen />;
    case 'journal':
      return <JournalScreen />;
    case 'notes-ideas':
      return <NotesIdeasScreen />;
    case 'projects':
      return <ProjectsScreen />;
    case 'ai-companion':
      return <AICompanionScreen />;
    case 'planner':
      return <ReviewsScreen key="planner" mode="planner" />;
    case 'daily-review':
      return <ReviewsScreen key="daily" mode="daily" />;
    case 'weekly-review':
      return <ReviewsScreen key="weekly" mode="weekly" />;
    case 'journey-map':
      return <JourneyMapScreen />;
    case 'search':
      return <GlobalSearchScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <HomeDashboard />;
  }
};

const RootGate: React.FC = () => {
  const { db, loading } = useApp();

  if (loading) {
    return (
      <div className="min-h-dvh bg-canvas flex items-center justify-center p-6">
        <span className="font-display text-lg font-semibold text-muted">Loading MindSpace…</span>
      </div>
    );
  }

  if (!db.settings.onboardingCompleted) {
    return <WelcomeAuthScreen />;
  }

  return (
    <AppShell>
      <ScreenRouter />
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <RootGate />
      </AppProvider>
    </ErrorBoundary>
  );
}

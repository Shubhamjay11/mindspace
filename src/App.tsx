import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { HomeDashboard } from './components/screens/HomeDashboard';
import { BrainDumpScreen } from './components/screens/BrainDumpScreen';
import { AIOrganisationReview } from './components/screens/AIOrganisationReview';
import { TaskManagerScreen } from './components/screens/TaskManagerScreen';
import { NotesIdeasScreen } from './components/screens/NotesIdeasScreen';
import { ProjectsScreen } from './components/screens/ProjectsScreen';
import { SettingsScreen } from './components/screens/SettingsScreen';
import { WelcomeAuthScreen } from './components/screens/WelcomeAuthScreen';
import { DiaryScreen } from './components/screens/DiaryScreen';
import { GoalsScreen } from './components/screens/GoalsScreen';
import { HabitsScreen } from './components/screens/HabitsScreen';
import { AskScreen } from './components/screens/AskScreen';
import { WorkScreen } from './components/screens/WorkScreen';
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
    case 'goals':
      return <GoalsScreen />;
    case 'habits':
      return <HabitsScreen />;
    case 'brain-dump':
      return <BrainDumpScreen />;
    case 'ai-organise':
      return <AIOrganisationReview />;
    case 'tasks':
      return <TaskManagerScreen />;
    case 'work':
      return <WorkScreen />;
    case 'journal':
      return <DiaryScreen />;
    case 'notes-ideas':
      return <NotesIdeasScreen />;
    case 'projects':
      return <ProjectsScreen />;
    case 'ask':
      return <AskScreen />;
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

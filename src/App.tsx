import React, { useState } from 'react';
import { Menu } from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { ModuleKey } from './types/dashboard';
import { Sidebar } from './components/Sidebar';
import { AuthModal } from './components/AuthModal';
import { CreateProgramModal } from './components/CreateProgramModal';
import { Toast } from './components/ui/Modal';
import { OverviewPage } from './components/pages/OverviewPage';
import { MembersPage } from './components/pages/MembersPage';
import { GuidelinesPage } from './components/pages/GuidelinesPage';
import { TasksPage } from './components/pages/TasksPage';
import { ContentPage } from './components/pages/ContentPage';
import { SeedingPage } from './components/pages/SeedingPage';
import { SchedulePage } from './components/pages/SchedulePage';
import { OnsitePage } from './components/pages/OnsitePage';
import { FinancePage } from './components/pages/FinancePage';
import { ResourcesPage } from './components/pages/ResourcesPage';
import { SettingsPage } from './components/pages/SettingsPage';

const DashboardShell: React.FC = () => {
  const { user, authLoading, activeProgram, toast } = useWorkspace();
  const [activeTab, setActiveTab] = useState<ModuleKey>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-500">
        Đang khởi tạo TTKT Hub...
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthModal />
        <Toast toast={toast} />
      </>
    );
  }

  const renderPage = () => {
    switch (activeTab) {
      case 'overview':
        return <OverviewPage onNavigate={setActiveTab} />;
      case 'members':
        return <MembersPage />;
      case 'guidelines':
        return <GuidelinesPage />;
      case 'tasks':
        return <TasksPage />;
      case 'content':
        return <ContentPage />;
      case 'seeding':
        return <SeedingPage />;
      case 'schedule':
        return <SchedulePage />;
      case 'onsite':
        return <OnsitePage />;
      case 'finance':
        return <FinancePage />;
      case 'resources':
        return <ResourcesPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <OverviewPage onNavigate={setActiveTab} />;
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onOpenCreateProgram={() => setCreateModalOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Mở menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 text-center">
            <p className="truncate text-sm font-extrabold text-slate-900">
              [{activeProgram.config.code}] TTKT Hub
            </p>
          </div>
          <div className="w-8" />
        </header>

        {/* Main Workspace */}
        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6 lg:p-8">
          {renderPage()}
        </main>
      </div>

      <CreateProgramModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
      />
      <Toast toast={toast} />
    </div>
  );
};

export function App() {
  return (
    <WorkspaceProvider>
      <DashboardShell />
    </WorkspaceProvider>
  );
}

export default App;

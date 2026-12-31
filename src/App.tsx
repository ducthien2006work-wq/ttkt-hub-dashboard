import React, { useEffect, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckSquare,
  LayoutDashboard,
  Megaphone,
  Menu,
} from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { ModuleKey } from './types/dashboard';
import { Sidebar, NAV_ITEMS } from './components/Sidebar';
import { AuthModal } from './components/AuthModal';
import { PendingApprovalGate } from './components/PendingApprovalGate';
import { CreateProgramModal } from './components/CreateProgramModal';
import { NotificationDrawer } from './components/NotificationDrawer';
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
import { AdminPage } from './components/pages/AdminPage';

const MOBILE_BOTTOM_TABS: { key: ModuleKey | 'more'; label: string; icon: React.FC<{ className?: string }> }[] = [
  { key: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { key: 'tasks', label: 'Task', icon: CheckSquare },
  { key: 'content', label: 'Content', icon: Megaphone },
  { key: 'schedule', label: 'Lịch họp', icon: CalendarClock },
  { key: 'more', label: 'Menu', icon: Menu },
];

function checkIsAdminPath(): boolean {
  const path = window.location.pathname.toLowerCase();
  return path === '/admin' || path.startsWith('/admin/');
}

const DashboardShell: React.FC = () => {
  const { user, isAdmin, authLoading, activeProgram, toast, unreadCount } = useWorkspace();
  const [activeTab, setActiveTab] = useState<ModuleKey>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(checkIsAdminPath);

  useEffect(() => {
    const onPopState = () => setIsAdminRoute(checkIsAdminPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openAdminRoute = () => {
    if (!checkIsAdminPath()) {
      window.history.pushState({}, '', '/admin');
    }
    setIsAdminRoute(true);
  };

  const closeAdminRoute = () => {
    if (checkIsAdminPath()) {
      window.history.pushState({}, '', '/');
    }
    setIsAdminRoute(false);
  };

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
        <AuthModal adminOnlyNotice={isAdminRoute} />
        <Toast toast={toast} />
      </>
    );
  }

  // Approval Gate: newly registered Supabase users must be approved by Leader/Owner first
  if (user.mode === 'supabase' && !isAdmin && user.approvalStatus !== 'approved') {
    return (
      <>
        <PendingApprovalGate />
        <Toast toast={toast} />
      </>
    );
  }

  // Dedicated standalone Admin Console route (/admin) — strictly separated from Workspace
  if (isAdminRoute) {
    return (
      <>
        <AdminPage
          onBackToWorkspace={closeAdminRoute}
          onOpenCreateProgram={() => setCreateModalOpen(true)}
        />
        <CreateProgramModal
          open={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
        />
        <Toast toast={toast} />
      </>
    );
  }

  const activeNavLabel = NAV_ITEMS.find((i) => i.key === activeTab)?.label || 'TTKT Hub';
  const isViewer = user.role === 'Viewer';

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
        return <SettingsPage onOpenAdmin={openAdminRoute} />;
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
        onOpenAdmin={openAdminRoute}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Universal Sticky Top Bar (Desktop utility + Mobile header) */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
              aria-label="Mở menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-slate-900">
                <span className="brand-text mr-1.5">[{activeProgram.config.code}]</span>
                <span className="hidden sm:inline">{activeProgram.config.name}</span>
                <span className="sm:hidden">{activeNavLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 sm:inline-flex">
              {user.role}
            </span>
            {!isViewer && (
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label="Mở trung tâm thông báo"
                className="relative inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                <span className="hidden sm:inline">Thông báo</span>
                {unreadCount > 0 && (
                  <span className="brand-bg absolute -top-1.5 -right-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-white shadow-xs">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace */}
        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 pb-24 sm:p-6 lg:p-8 lg:pb-8">
          {renderPage()}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Điều hướng nhanh di động"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 pt-1.5 backdrop-blur lg:hidden"
      >
        {MOBILE_BOTTOM_TABS.map((item) => {
          const Icon = item.icon;
          const isMore = item.key === 'more';
          const isActive = !isMore && activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (isMore) setMobileOpen(true);
                else setActiveTab(item.key as ModuleKey);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-bold transition cursor-pointer ${
                isActive ? 'brand-text' : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {!isViewer && (
        <NotificationDrawer
          open={notifOpen}
          onClose={() => setNotifOpen(false)}
          onNavigate={setActiveTab}
        />
      )}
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

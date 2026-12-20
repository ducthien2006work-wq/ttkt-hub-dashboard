import React from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckSquare,
  ChevronDown,
  Cloud,
  CloudOff,
  FolderKanban,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Plus,
  Radio,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AuthUser, ModuleKey } from '../types/dashboard';
import { useWorkspace } from '../context/WorkspaceContext';
import { getPermissions, ROLE_META } from '../lib/permissions';
import { cn, getInitials } from '../lib/utils';

export interface NavItemDef {
  key: ModuleKey;
  label: string;
  icon: React.FC<{ className?: string }>;
  group: 'Chính' | 'Truyền thông' | 'Vận hành' | 'Hệ thống';
}

export const NAV_ITEMS: NavItemDef[] = [
  { key: 'overview', label: 'Tổng quan', icon: LayoutDashboard, group: 'Chính' },
  { key: 'members', label: 'Nhân sự & Follow', icon: Users, group: 'Chính' },
  { key: 'guidelines', label: 'Quy chế & Guideline', icon: BookOpen, group: 'Chính' },
  { key: 'tasks', label: 'Task Tracking', icon: CheckSquare, group: 'Truyền thông' },
  { key: 'content', label: 'Content Tracking', icon: Megaphone, group: 'Truyền thông' },
  { key: 'seeding', label: 'Seeding & KPI', icon: Radio, group: 'Truyền thông' },
  { key: 'schedule', label: 'Lịch bận & Họp', icon: CalendarClock, group: 'Vận hành' },
  { key: 'onsite', label: 'Onsite & Live', icon: FolderKanban, group: 'Vận hành' },
  { key: 'finance', label: 'Thực chi', icon: Wallet, group: 'Vận hành' },
  { key: 'resources', label: 'Biên bản & Asset', icon: HardDrive, group: 'Vận hành' },
  { key: 'settings', label: 'Cài đặt', icon: Settings, group: 'Hệ thống' },
];

interface SidebarProps {
  activeTab: ModuleKey;
  onSelect: (key: ModuleKey) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenCreateProgram: () => void;
  onOpenAdmin: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelect,
  mobileOpen,
  onCloseMobile,
  onOpenCreateProgram,
  onOpenAdmin,
}) => {
  const {
    user,
    isAdmin,
    programs,
    activeProgram,
    setActiveProgramId,
    syncStatus,
    signOut,
    switchDemoRole,
    pendingProfiles,
  } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');

  const visibleItems = NAV_ITEMS.filter(
    (item) => item.key === 'settings' || activeProgram.config.enabledModules[item.key] !== false
  );

  const groups: NavItemDef['group'][] = ['Chính', 'Truyền thông', 'Vận hành', 'Hệ thống'];

  const syncBadge = {
    local: { icon: CloudOff, label: 'Local Workspace', cls: 'bg-slate-100 text-slate-600' },
    synced: { icon: Cloud, label: 'Cloud Realtime ✓', cls: 'bg-emerald-50 text-emerald-700' },
    syncing: { icon: RefreshCw, label: 'Đang đồng bộ...', cls: 'bg-amber-50 text-amber-700' },
    error: { icon: CloudOff, label: 'Lỗi đồng bộ Cloud', cls: 'bg-rose-50 text-rose-700' },
  }[syncStatus];

  const SyncIcon = syncBadge.icon;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white shadow-xs">
            {activeProgram.config.code.slice(0, 2) || 'TT'}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold leading-tight text-slate-900">
              TTKT Hub
            </p>
            <p className="truncate text-[11px] font-medium text-slate-500">
              {activeProgram.config.orgName}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Program Switcher */}
      <div className="border-b border-slate-100 px-3.5 py-3">
        <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Chương trình
        </label>
        <div className="relative">
          <select
            value={activeProgram.config.id}
            onChange={(e) => setActiveProgramId(e.target.value)}
            className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 py-2 pr-8 pl-3 text-xs font-bold text-slate-800 transition hover:border-slate-300 focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none cursor-pointer"
          >
            {programs.map((p) => (
              <option key={p.config.id} value={p.config.id}>
                [{p.config.code}] {p.config.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        </div>
        {perms.canManagePrograms && (
          <button
            type="button"
            onClick={() => {
              onOpenCreateProgram();
              onCloseMobile();
            }}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Chương trình mới
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {groups.map((grp) => {
          const items = visibleItems.filter((i) => i.group === grp);
          if (items.length === 0) return null;
          return (
            <div key={grp}>
              <p className="mb-1 px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {grp}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        onSelect(item.key);
                        onCloseMobile();
                      }}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-semibold transition cursor-pointer',
                        active
                          ? 'brand-soft-bg brand-text'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      )}
                    >
                      <Icon className={cn('h-4 w-4 shrink-0', active ? 'brand-text' : 'text-slate-400')} />
                      <span className="truncate flex-1 text-left">{item.label}</span>
                      {item.key === 'members' && perms.canManageMembers && pendingProfiles.length > 0 && (
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-white">
                          {pendingProfiles.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Sync status + Admin Console (Owner only) + User Footer */}
      <div className="border-t border-slate-100 p-3 space-y-2.5">
        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              onOpenAdmin();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Admin Console
          </button>
        )}

        <div
          className={cn(
            'flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] font-semibold',
            syncBadge.cls
          )}
        >
          <SyncIcon className={cn('h-3.5 w-3.5 shrink-0', syncStatus === 'syncing' && 'animate-spin')} />
          <span className="truncate">{syncBadge.label}</span>
        </div>

        {user && (
          <div className="space-y-2 rounded-xl bg-slate-50 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="brand-bg flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white">
                  {getInitials(user.name)}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-800">{user.name}</p>
                  <p className="truncate text-[10px] font-semibold brand-text">
                    {ROLE_META[user.role]?.label || user.role}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                title="Đăng xuất"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white hover:text-rose-600 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
            {user.mode === 'local' && (
              <div className="flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2">
                <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                  Vai trò:
                </span>
                <select
                  aria-label="Chuyển vai trò trải nghiệm"
                  value={user.role}
                  onChange={(e) => switchDemoRole(e.target.value as AuthUser['role'])}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  <option value="Leader">Leader</option>
                  <option value="Vice-Leader">Vice-Leader</option>
                  <option value="Member">Member</option>
                  <option value="Viewer">Viewer</option>
                </select>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden h-screen w-64 shrink-0 border-r border-slate-200 lg:sticky lg:top-0 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <aside className="h-full w-72 max-w-[82vw] border-r border-slate-200 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};

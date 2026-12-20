import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  FolderKanban,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AuthUser, CloudMemberProfile, NotificationSettings } from '../../types/dashboard';
import { PERMISSION_MATRIX } from '../../lib/permissions';
import { getOwnerEmails } from '../../lib/admin';
import { getSupabaseClient, getSupabaseConfig } from '../../lib/supabase';
import { formatTimeAgo, getNotificationSettings } from '../../lib/notifications';
import {
  Badge,
  StatCard,
  inputCls,
  labelCls,
  primaryBtnCls,
  secondaryBtnCls,
} from '../ui/Modal';

interface AdminPageProps {
  onBackToWorkspace: () => void;
  onOpenCreateProgram: () => void;
}

type AdminTab = 'programs' | 'users' | 'infra' | 'audit';

export const AdminPage: React.FC<AdminPageProps> = ({
  onBackToWorkspace,
  onOpenCreateProgram,
}) => {
  const {
    user,
    isAdmin,
    programs,
    activeProgram,
    setActiveProgramId,
    updateActiveProgram,
    duplicateProgramStructure,
    deleteProgram,
    resetSampleProgram,
    exportProgramJson,
    importProgramJson,
    configureSupabase,
    refreshFromCloud,
    cloudSource,
    syncStatus,
    allNotifications,
    clearAllNotifications,
    pushNotification,
    resendNotificationEmail,
    reviewMemberRegistration,
    notify,
  } = useWorkspace();

  const [tab, setTab] = useState<AdminTab>('programs');
  const [cloudProfiles, setCloudProfiles] = useState<CloudMemberProfile[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(false);

  const existingSb = getSupabaseConfig();
  const [sbUrl, setSbUrl] = useState(existingSb.url);
  const [sbKey, setSbKey] = useState(existingSb.anonKey);
  const [sbTesting, setSbTesting] = useState(false);
  const [sbMsg, setSbMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sysStats = useMemo(() => {
    const totalMembers = programs.reduce((s, p) => s + p.members.length, 0);
    const totalActiveTasks = programs.reduce(
      (s, p) => s + p.tasks.filter((t) => t.status !== 'Done').length,
      0
    );
    const totalPosts = programs.reduce((s, p) => s + p.contentPosts.length, 0);
    return { totalMembers, totalActiveTasks, totalPosts };
  }, [programs]);

  const loadCloudProfiles = async () => {
    const client = getSupabaseClient();
    if (!client || user?.mode !== 'supabase' || !isAdmin) return;
    setProfilesLoading(true);
    try {
      const { data } = await client
        .from('ttkt_profiles')
        .select(
          'id, email, full_name, role, is_owner, approval_status, requested_program_id, onboarding_data, rejection_reason, updated_at'
        )
        .order('updated_at', { ascending: false });
      if (data) {
        setCloudProfiles(data as CloudMemberProfile[]);
      }
    } catch {
      // Fallback if is_owner column not yet migrated
      try {
        const { data } = await client
          .from('ttkt_profiles')
          .select('id, full_name, role')
          .order('updated_at', { ascending: false });
        if (data) {
          setCloudProfiles(
            (data as { id: string; full_name: string | null; role: AuthUser['role'] }[]).map(
              (row) => ({
                ...row,
                email: '',
                approval_status: 'pending' as const,
                requested_program_id: null,
                updated_at: '',
              })
            )
          );
        }
      } catch {
        // ignore
      }
    } finally {
      setProfilesLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) void loadCloudProfiles();
  }, [isAdmin, user?.mode]);

  // HARD SECURITY GUARD: Non-owners see ZERO admin UI or data
  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/15 text-rose-400">
            <Lock className="h-7 w-7" />
          </div>
          <p className="mt-4 font-mono text-xs font-bold tracking-widest text-rose-400">
            ERROR 403 · ACCESS DENIED
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold">Truy cập bị từ chối</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Trang <strong>Admin Console</strong> được tách riêng và chỉ cho phép tài khoản chủ sở hữu hệ thống truy cập.
          </p>
          {user && (
            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2.5 text-xs text-slate-400">
              Đang đăng nhập: <strong className="text-slate-200">{user.name}</strong> ({user.email}) · Vai trò:{' '}
              <strong className="text-slate-200">{user.role}</strong>
            </div>
          )}
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-900 transition hover:bg-slate-200 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Về Workspace
          </button>
        </div>
      </div>
    );
  }

  const notifCfg = getNotificationSettings(activeProgram.config);
  const ownerList = getOwnerEmails();

  const updateProfileRole = async (profileId: string, role: AuthUser['role']) => {
    const client = getSupabaseClient();
    if (!client) return;
    const { error } = await client
      .from('ttkt_profiles')
      .update({ role, updated_at: new Date().toISOString() })
      .eq('id', profileId);
    if (error) {
      notify(`Không cập nhật được quyền: ${error.message}`, 'error');
      return;
    }
    const targetProfile = cloudProfiles.find((p) => p.id === profileId);
    setCloudProfiles((prev) =>
      prev.map((p) => (p.id === profileId ? { ...p, role } : p))
    );
    if (targetProfile?.email) {
      const emailLower = targetProfile.email.trim().toLowerCase();
      const memberRole = role === 'Viewer' ? 'Support' : role;
      const hasMatch = activeProgram.members.some(
        (m) => m.email.trim().toLowerCase() === emailLower
      );
      if (hasMatch) {
        updateActiveProgram((prev) => ({
          ...prev,
          members: prev.members.map((m) =>
            m.email.trim().toLowerCase() === emailLower ? { ...m, role: memberRole } : m
          ),
        }));
      }
    }
    notify(`Đã cập nhật vai trò thành ${role}.`);
  };

  const updateNotifCfg = (patch: Partial<NotificationSettings>) => {
    updateActiveProgram((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        notificationSettings: {
          ...getNotificationSettings(prev.config),
          ...patch,
        },
      },
    }));
  };

  const handleSaveSupabase = async () => {
    setSbTesting(true);
    setSbMsg(null);
    const res = await configureSupabase(sbUrl, sbKey);
    setSbMsg({ text: res.message, ok: res.ok });
    setSbTesting(false);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importProgramJson(String(reader.result || ''));
      if (!res.ok) notify(res.message, 'error');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleTestEmail = async () => {
    const recipient = user?.email || activeProgram.members[0]?.email || '';
    const res = await pushNotification({
      type: 'task_assigned',
      title: `[${activeProgram.config.code}] Email thử nghiệm từ Admin Console`,
      message: 'Kiểm tra kết nối gửi email tự động & nhắc hạn.',
      recipientName: user?.name || 'Owner',
      recipientEmail: recipient,
      ccEmails: [],
      actorName: user?.name || 'Owner',
      targetTab: 'settings',
      emailSubject: `[${activeProgram.config.code}] Test thông báo email tự động`,
      emailBody: 'Xin chào!\nHệ thống thông báo email từ TTKT Hub Admin Console đang hoạt động.',
    });
    notify(
      res.emailStatus === 'sent'
        ? `Đã gửi email test thành công tới ${recipient}!`
        : `Đã tạo thông báo test! (${res.emailNote})`,
      res.emailStatus === 'sent' ? 'success' : 'info'
    );
  };

  const ADMIN_TABS: { key: AdminTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { key: 'programs', label: 'Chương trình', icon: FolderKanban },
    { key: 'users', label: 'Tài khoản & RBAC', icon: Users },
    { key: 'infra', label: 'Cloud & Email', icon: Cloud },
    { key: 'audit', label: 'Bảo mật & Log', icon: ShieldAlert },
  ];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Standalone Dark Owner Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900 text-white shadow-md">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <div className="brand-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-base font-extrabold tracking-tight sm:text-lg">
                  TTKT Hub · Admin Console
                </h1>
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  Owner Verified
                </span>
              </div>
              <p className="truncate text-xs text-slate-400">{user?.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToWorkspace}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Về Workspace
          </button>
        </div>

        {/* Admin Sub-Nav */}
        <div className="border-t border-slate-800/80 bg-slate-950/40">
          <div className="no-scrollbar mx-auto flex max-w-[1380px] gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
            {ADMIN_TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1380px] space-y-6 p-4 sm:p-6 lg:p-8">
        {tab === 'programs' && (
          <div className="space-y-6">
            {/* System KPIs */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Tổng chương trình"
                value={programs.length}
                hint={`Đang mở: ${activeProgram.config.code}`}
                icon={<FolderKanban className="h-5 w-5" />}
                tone="brand"
              />
              <StatCard
                label="Tổng nhân sự"
                value={sysStats.totalMembers}
                hint="Cộng dồn tất cả chương trình"
                icon={<Users className="h-5 w-5" />}
                tone="sky"
              />
              <StatCard
                label="Task đang chạy"
                value={sysStats.totalActiveTasks}
                hint={`${sysStats.totalPosts} bài Content Calendar`}
                icon={<Bell className="h-5 w-5" />}
                tone="amber"
              />
              <StatCard
                label="Trạng thái Cloud"
                value={
                  syncStatus === 'synced'
                    ? 'Online'
                    : syncStatus === 'error'
                    ? 'Lỗi'
                    : 'Local'
                }
                hint={cloudSource === 'env' ? 'Biến môi trường Vercel' : cloudSource === 'local' ? 'Cấu hình trình duyệt' : 'Chưa kết nối Supabase'}
                icon={<Database className="h-5 w-5" />}
                tone={syncStatus === 'synced' ? 'emerald' : syncStatus === 'error' ? 'rose' : 'slate'}
              />
            </div>

            {/* Global Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div>
                <h2 className="text-base font-bold text-slate-900">Chương trình</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={onOpenCreateProgram} className={primaryBtnCls}>
                  <Plus className="h-4 w-4" /> Tạo mới
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={secondaryBtnCls}
                >
                  <Upload className="h-4 w-4" /> Nhập JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button type="button" onClick={resetSampleProgram} className={secondaryBtnCls}>
                  <RotateCcw className="h-4 w-4" /> Khôi phục mẫu
                </button>
              </div>
            </div>

            {/* Programs Table / Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {programs.map((p) => {
                const isActive = p.config.id === activeProgram.config.id;
                return (
                  <div
                    key={p.config.id}
                    className={`rounded-2xl border bg-white p-5 shadow-xs space-y-3 ${
                      isActive ? 'border-slate-900 ring-1 ring-slate-900/10' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-white shadow-xs"
                            style={{ backgroundColor: p.config.primaryColor }}
                          />
                          <span className="font-mono text-xs font-bold text-slate-500">
                            {p.config.code}
                          </span>
                          {isActive && <Badge tone="emerald">Đang mở</Badge>}
                        </div>
                        <h3 className="mt-1 text-base font-bold text-slate-900 truncate">
                          {p.config.name}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {p.config.orgName} • {p.config.period}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                      <div>
                        <p className="font-extrabold text-slate-900 text-base">{p.members.length}</p>
                        <p className="text-slate-500">Thành viên</p>
                      </div>
                      <div>
                        <p className="font-extrabold text-slate-900 text-base">{p.tasks.length}</p>
                        <p className="text-slate-500">Task</p>
                      </div>
                      <div>
                        <p className="font-extrabold text-slate-900 text-base">{p.contentPosts.length}</p>
                        <p className="text-slate-500">Bài đăng</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProgramId(p.config.id);
                          onBackToWorkspace();
                        }}
                        className={primaryBtnCls}
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Mở
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          duplicateProgramStructure(
                            p.config.id,
                            `${p.config.name} (Mùa mới)`,
                            `${p.config.code}2`
                          )
                        }
                        className={secondaryBtnCls}
                      >
                        <Copy className="h-3.5 w-3.5" /> Nhân bản
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProgramId(p.config.id);
                          exportProgramJson();
                        }}
                        className={secondaryBtnCls}
                      >
                        <Download className="h-3.5 w-3.5" /> JSON
                      </button>
                      {programs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void deleteProgram(p.config.id)}
                          className="ml-auto inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Xóa
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'users' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-900 bg-slate-900 p-5 text-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">Owner Whitelist</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    <code>VITE_ADMIN_EMAILS</code>
                  </p>
                </div>
                <Badge tone="emerald" className="bg-emerald-500/20 text-emerald-200 border-emerald-400/30">
                  Bảo vệ 2 lớp
                </Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {ownerList.map((email) => (
                  <code
                    key={email}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-bold text-emerald-300"
                  >
                    {email}
                  </code>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Tài khoản Cloud ({cloudProfiles.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => void loadCloudProfiles()}
                  className={secondaryBtnCls}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${profilesLoading ? 'animate-spin' : ''}`} />
                  Tải lại
                </button>
              </div>

              {user?.mode !== 'supabase' ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                  Bạn đang ở chế độ <strong>Local Workspace</strong>. Hãy kết nối Supabase trong tab{' '}
                  <strong>Hạ tầng Cloud &amp; Email</strong> và đăng nhập tài khoản Cloud để quản lý thành viên online.
                </div>
              ) : cloudProfiles.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Chưa có hồ sơ nào trong bảng <code>ttkt_profiles</code>. Hãy chạy lại file <code>supabase/schema.sql</code> trong Supabase SQL Editor.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {cloudProfiles.map((pf) => {
                    const reqProg = programs.find((p) => p.config.id === pf.requested_program_id);
                    const statusBadge = pf.is_owner || pf.approval_status === 'approved'
                      ? { tone: 'emerald' as const, label: 'Đã duyệt' }
                      : pf.approval_status === 'rejected'
                      ? { tone: 'rose' as const, label: 'Từ chối' }
                      : { tone: 'amber' as const, label: 'Chờ duyệt' };
                    return (
                      <div
                        key={pf.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-slate-900">
                              {pf.full_name || 'Thành viên'}
                            </p>
                            {pf.is_owner && (
                              <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                                Owner
                              </span>
                            )}
                            <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {pf.email || pf.id}
                            {reqProg ? ` · ĐK: [${reqProg.config.code}] ${reqProg.config.name}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {!pf.is_owner && pf.approval_status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  void reviewMemberRegistration(
                                    pf,
                                    'approved',
                                    pf.role || 'Member',
                                    pf.requested_program_id || activeProgram.config.id
                                  ).then(() => loadCloudProfiles());
                                }}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                Duyệt
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  void reviewMemberRegistration(
                                    pf,
                                    'rejected',
                                    pf.role || 'Member'
                                  ).then(() => loadCloudProfiles());
                                }}
                                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </>
                          )}
                          {!pf.is_owner && pf.approval_status === 'approved' && pf.id !== user.id && (
                            <button
                              type="button"
                              onClick={() => {
                                void reviewMemberRegistration(
                                  pf,
                                  'rejected',
                                  'Member',
                                  undefined,
                                  'Quyền truy cập đã bị thu hồi bởi Owner.'
                                ).then((res) => {
                                  if (res.ok && pf.email) {
                                    const targetEmail = pf.email.trim().toLowerCase();
                                    updateActiveProgram((prev) => ({
                                      ...prev,
                                      members: prev.members.filter(
                                        (m) => m.email.trim().toLowerCase() !== targetEmail
                                      ),
                                    }));
                                  }
                                  void loadCloudProfiles();
                                });
                              }}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              Thu hồi
                            </button>
                          )}
                          <select
                            value={pf.role}
                            disabled={pf.id === user.id || Boolean(pf.is_owner)}
                            onChange={(e) =>
                              void updateProfileRole(pf.id, e.target.value as AuthUser['role'])
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-bold text-slate-700 disabled:opacity-60"
                          >
                            <option value="Leader">Leader</option>
                            <option value="Vice-Leader">Vice-Leader</option>
                            <option value="Member">Member</option>
                            <option value="Viewer">Viewer</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
              <h2 className="text-base font-bold text-slate-900">Ma trận phân quyền RBAC</h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Chức năng</th>
                      <th className="px-3 py-2.5 text-center">Leader</th>
                      <th className="px-3 py-2.5 text-center">Vice-Leader</th>
                      <th className="px-3 py-2.5 text-center">Member</th>
                      <th className="px-3 py-2.5 text-center">Viewer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {PERMISSION_MATRIX.map((row) => (
                      <tr key={row.capability}>
                        <td className="px-4 py-2.5 font-medium text-slate-800">{row.capability}</td>
                        {[row.leader, row.viceLeader, row.member, row.viewer].map((ok, i) => (
                          <td key={i} className="px-3 py-2.5 text-center font-bold">
                            {ok ? <span className="text-emerald-600">✓</span> : <span className="text-slate-300">—</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'infra' && (
          <div className="space-y-6">
            {/* Supabase Cloud Connection */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cloud className="h-5 w-5 brand-text" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Supabase Cloud
                    </h2>
                  </div>
                </div>
                <Badge tone={syncStatus === 'synced' ? 'emerald' : syncStatus === 'error' ? 'rose' : 'slate'}>
                  <Database className="h-3 w-3" />
                  {syncStatus === 'synced'
                    ? 'Đã đồng bộ'
                    : syncStatus === 'syncing'
                    ? 'Đang đồng bộ'
                    : syncStatus === 'error'
                    ? 'Lỗi kết nối'
                    : 'Local Mode'}
                </Badge>
              </div>

              {cloudSource === 'env' && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  Đang sử dụng biến môi trường Vercel (<code>VITE_SUPABASE_URL</code> &amp; <code>VITE_SUPABASE_ANON_KEY</code>).
                </div>
              )}
              {sbMsg && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    sbMsg.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {sbMsg.text}
                </div>
              )}

              <div className="grid gap-3.5 md:grid-cols-2">
                <div>
                  <label className={labelCls}>Supabase Project URL</label>
                  <input
                    type="url"
                    className={inputCls}
                    placeholder="https://xxxxx.supabase.co"
                    value={sbUrl}
                    onChange={(e) => setSbUrl(e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls}>Supabase Anon Public Key</label>
                  <input
                    type="text"
                    className={inputCls}
                    placeholder="eyJhbGciOi..."
                    value={sbKey}
                    onChange={(e) => setSbKey(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={sbTesting}
                  onClick={() => void handleSaveSupabase()}
                  className={primaryBtnCls}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {sbTesting ? 'Đang test...' : 'Lưu & Test'}
                </button>
                <button
                  type="button"
                  onClick={() => void refreshFromCloud()}
                  className={secondaryBtnCls}
                >
                  <RefreshCw className="h-4 w-4" /> Đồng bộ
                </button>
              </div>
            </div>

            {/* Email & Notification Engine */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Mail className="h-5 w-5 brand-text" />
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Email &amp; Thông báo ({activeProgram.config.code})
                    </h2>
                    <Badge tone="emerald">Tự động quét 08:00 (VN)</Badge>
                  </div>
                </div>
                <button type="button" onClick={() => void handleTestEmail()} className={secondaryBtnCls}>
                  <Send className="h-4 w-4" /> Gửi test
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className={labelCls}>Chế độ gửi Email</label>
                  <select
                    className={inputCls}
                    value={notifCfg.emailProvider}
                    onChange={(e) =>
                      updateNotifCfg({
                        emailProvider: e.target.value as NotificationSettings['emailProvider'],
                      })
                    }
                  >
                    <option value="vercel_resend">Vercel API (Gmail SMTP / Resend)</option>
                    <option value="webhook">Webhook (Google Apps Script / n8n)</option>
                    <option value="mailto_only">Chỉ nút Mở Mail thủ công</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Tên người gửi</label>
                  <input
                    className={inputCls}
                    value={notifCfg.senderName}
                    onChange={(e) => updateNotifCfg({ senderName: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Nhắc trước hạn (ngày)</label>
                  <input
                    type="number"
                    min={0}
                    max={14}
                    className={inputCls}
                    value={notifCfg.remindDaysBefore}
                    onChange={(e) =>
                      updateNotifCfg({ remindDaysBefore: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                </div>
              </div>

              {notifCfg.emailProvider === 'webhook' && (
                <div>
                  <label className={labelCls}>Webhook URL</label>
                  <input
                    type="url"
                    className={inputCls}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    value={notifCfg.webhookUrl}
                    onChange={(e) => updateNotifCfg({ webhookUrl: e.target.value })}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs font-semibold text-slate-700">
                {[
                  { key: 'autoEmailEnabled', label: 'Bật tự động gửi Email' },
                  { key: 'ccBackupOnOverdue', label: 'Tự CC dự phòng khi trễ hạn' },
                  { key: 'notifyOnAssign', label: 'Báo P.I.C khi giao task' },
                  { key: 'notifyOnSubmit', label: 'Báo Lead/Vice khi nộp bài' },
                  { key: 'notifyOnFeedback', label: 'Báo P.I.C khi có feedback' },
                  { key: 'notifyOnDeadline', label: 'Quét & nhắc deadline tự động' },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(notifCfg[opt.key as keyof NotificationSettings])}
                      onChange={(e) =>
                        updateNotifCfg({ [opt.key]: e.target.checked } as Partial<NotificationSettings>)
                      }
                      className="h-4 w-4 accent-[var(--brand-primary)]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'audit' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[
                {
                  title: 'Khóa Admin Console (/admin)',
                  desc: 'Chỉ email trong VITE_ADMIN_EMAILS hoặc bản ghi is_owner = true trong Supabase mới mở được.',
                  ok: true,
                },
                {
                  title: 'Bảo mật Row Level Security (Supabase)',
                  desc: 'File supabase/schema.sql khóa UPDATE role & DELETE chương trình cho riêng Owner.',
                  ok: true,
                },
                {
                  title: 'Sao lưu JSON định kỳ',
                  desc: 'Khuyến nghị xuất JSON cuối mỗi tuần hoặc sau mỗi sự kiện để lưu bản dự phòng ngoài Drive.',
                  ok: true,
                },
                {
                  title: 'Repository GitHub & Secret',
                  desc: 'Không commit .env hay RESEND_API_KEY lên repo (đặc biệt khi repo để Public).',
                  ok: true,
                },
              ].map((c) => (
                <div
                  key={c.title}
                  className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{c.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{c.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Nhật ký thông báo ({allNotifications.length})
                  </h2>
                </div>
                {allNotifications.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllNotifications}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Xóa log
                  </button>
                )}
              </div>

              {allNotifications.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  Chưa có thông báo nào được phát sinh trong chương trình này.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {allNotifications.slice(0, 30).map((n) => (
                    <div
                      key={n.id}
                      className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-slate-900">{n.title}</p>
                        <p className="mt-0.5 break-words text-slate-500">
                          Tới: <strong>{n.recipientName}</strong> ({n.recipientEmail || 'chưa có mail'})
                          {n.ccEmails.length > 0 ? ` · CC: ${n.ccEmails.join(', ')}` : ''} ·{' '}
                          {formatTimeAgo(n.createdAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge
                          tone={
                            n.emailStatus === 'sent'
                              ? 'emerald'
                              : n.emailStatus === 'failed'
                              ? 'rose'
                              : 'slate'
                          }
                        >
                          {n.emailStatus === 'sent'
                            ? 'Sent'
                            : n.emailStatus === 'failed'
                            ? 'Failed'
                            : 'Local/Mailto'}
                        </Badge>
                        {n.recipientEmail && (
                          <button
                            type="button"
                            onClick={() => void resendNotificationEmail(n.id)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Gửi lại
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

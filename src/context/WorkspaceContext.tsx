import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AuthUser, Member, NotificationItem, ProgramData, SyncStatus } from '../types/dashboard';
import {
  CreateBlankProgramInput,
  createBlankProgram,
  createSampleProgram,
} from '../data/seedData';
import {
  deleteCloudProgram,
  loadCloudPrograms,
  readActiveProgramId,
  readLocalPrograms,
  readLocalUser,
  saveCloudProgram,
  subscribeToCloudPrograms,
  writeActiveProgramId,
  writeLocalPrograms,
  writeLocalUser,
} from '../lib/storage';
import { getSupabaseClient, getSupabaseConfig, saveSupabaseConfig } from '../lib/supabase';
import { createDeadlineNotifications, dispatchNotificationEmail } from '../lib/notifications';
import { isOwnerEmail, isSuperAdmin } from '../lib/admin';
import { darkenHex, hexToRgba, uid } from '../lib/utils';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface WorkspaceContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  programs: ProgramData[];
  activeProgram: ProgramData;
  activeProgramId: string;
  syncStatus: SyncStatus;
  cloudConfigured: boolean;
  cloudSource: 'env' | 'local' | 'none';
  toast: ToastMessage | null;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  setActiveProgramId: (id: string) => void;
  updateActiveProgram: (updater: (prev: ProgramData) => ProgramData) => void;
  createProgram: (input: CreateBlankProgramInput) => ProgramData;
  duplicateProgramStructure: (sourceId: string, newName: string, newCode: string) => ProgramData | null;
  deleteProgram: (id: string) => Promise<void>;
  resetSampleProgram: () => void;
  exportProgramJson: () => void;
  importProgramJson: (rawJson: string) => { ok: boolean; message: string };
  signInDemo: (name: string, role: AuthUser['role'], email?: string) => void;
  switchDemoRole: (role: AuthUser['role']) => void;
  isAdmin: boolean;
  signInSupabase: (email: string, password: string) => Promise<{ ok: boolean; message: string }>;
  signUpSupabase: (email: string, password: string, name: string) => Promise<{ ok: boolean; message: string }>;
  signOut: () => Promise<void>;
  configureSupabase: (url: string, anonKey: string) => Promise<{ ok: boolean; message: string }>;
  refreshFromCloud: () => Promise<void>;
  notifications: NotificationItem[];
  unreadCount: number;
  pushNotification: (
    input: Omit<NotificationItem, 'id' | 'createdAt' | 'read' | 'emailStatus'> & { sendEmail?: boolean }
  ) => Promise<NotificationItem>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  runDeadlineScan: (showToast?: boolean) => Promise<number>;
  resendNotificationEmail: (id: string) => Promise<void>;
  updateMemberBackupContact: (
    memberId: string,
    patch: Pick<Member, 'backupContactName' | 'backupPhone' | 'backupEmail' | 'backupChannel' | 'backupNote'>
  ) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [programs, setPrograms] = useState<ProgramData[]>(() => {
    const existing = readLocalPrograms();
    if (existing.length > 0) return existing;
    const sample = createSampleProgram();
    writeLocalPrograms([sample]);
    return [sample];
  });

  const [activeProgramId, setActiveProgramIdState] = useState<string>(() => {
    const saved = readActiveProgramId();
    const list = readLocalPrograms();
    if (saved && list.some((p) => p.config.id === saved)) return saved;
    return list[0]?.config.id || 'prog-sample-ev26';
  });

  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = readLocalUser();
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  });

  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [cloudMeta, setCloudMeta] = useState(() => getSupabaseConfig());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    getSupabaseConfig().source !== 'none' ? 'syncing' : 'local'
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = uid('toast');
    setToast({ id, text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3200);
  }, []);

  const activeProgram = useMemo(() => {
    return programs.find((p) => p.config.id === activeProgramId) || programs[0] || createSampleProgram();
  }, [programs, activeProgramId]);

  // Apply dynamic brand theme CSS variables whenever activeProgram changes
  useEffect(() => {
    const primary = activeProgram.config.primaryColor || '#D92D20';
    const accent = activeProgram.config.accentColor || '#F97316';
    const root = document.documentElement;
    root.style.setProperty('--brand-primary', primary);
    root.style.setProperty('--brand-primary-hover', darkenHex(primary, 0.16));
    root.style.setProperty('--brand-soft', hexToRgba(primary, 0.08));
    root.style.setProperty('--brand-soft-border', hexToRgba(primary, 0.25));
    root.style.setProperty('--brand-accent', accent);
    root.style.setProperty('--brand-accent-soft', hexToRgba(accent, 0.1));
    document.title = `${activeProgram.config.code} · TTKT Hub`;
  }, [activeProgram.config.primaryColor, activeProgram.config.accentColor, activeProgram.config.code]);

  const setActiveProgramId = useCallback((id: string) => {
    setActiveProgramIdState(id);
    writeActiveProgramId(id);
  }, []);

  const refreshFromCloud = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) {
      setSyncStatus('local');
      return;
    }
    setSyncStatus('syncing');
    try {
      const cloudList = await loadCloudPrograms();
      if (cloudList && cloudList.length > 0) {
        setPrograms(cloudList);
        writeLocalPrograms(cloudList);
        setActiveProgramIdState((curr) =>
          cloudList.some((p) => p.config.id === curr) ? curr : cloudList[0].config.id
        );
      } else if (cloudList && cloudList.length === 0) {
        // Seed sample program into cloud on first login if table is empty
        const localCurrent = readLocalPrograms();
        const seed = localCurrent[0] || createSampleProgram();
        await saveCloudProgram(seed, user?.id);
        setPrograms([seed]);
        writeLocalPrograms([seed]);
        setActiveProgramIdState(seed.config.id);
      }
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  }, [user?.id]);

  // Check Supabase auth session on mount / config change
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setAuthLoading(false);
      setSyncStatus('local');
      return;
    }

    let mounted = true;
    const loadCloudUser = async (su: { id: string; email?: string; user_metadata?: unknown }) => {
      const meta = su.user_metadata as { full_name?: string; role?: AuthUser['role'] } | undefined;
      let resolvedRole: AuthUser['role'] = meta?.role || 'Member';
      let resolvedName = meta?.full_name || su.email?.split('@')[0] || 'Thành viên';
      let resolvedIsOwner = isOwnerEmail(su.email);
      try {
        const { data: profile } = await client
          .from('ttkt_profiles')
          .select('full_name, role, is_owner')
          .eq('id', su.id)
          .maybeSingle();
        if (profile) {
          if (profile.role && ['Leader', 'Vice-Leader', 'Member', 'Viewer'].includes(profile.role)) {
            resolvedRole = profile.role as AuthUser['role'];
          }
          if (profile.full_name) resolvedName = profile.full_name;
          if (profile.is_owner === true) resolvedIsOwner = true;
        }
      } catch {
        // Fallback if is_owner column not yet migrated
        try {
          const { data: profile } = await client
            .from('ttkt_profiles')
            .select('full_name, role')
            .eq('id', su.id)
            .maybeSingle();
          if (profile) {
            if (profile.role && ['Leader', 'Vice-Leader', 'Member', 'Viewer'].includes(profile.role)) {
              resolvedRole = profile.role as AuthUser['role'];
            }
            if (profile.full_name) resolvedName = profile.full_name;
          }
        } catch {
          // ignore
        }
      }
      if (!mounted) return;
      setUser({
        id: su.id,
        email: su.email || '',
        name: resolvedName,
        role: resolvedRole,
        mode: 'supabase',
        isOwner: resolvedIsOwner,
      });
    };

    void client.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      if (data.session?.user) {
        await loadCloudUser(data.session.user);
      }
      if (mounted) setAuthLoading(false);
    });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        void loadCloudUser(session.user);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [cloudMeta.url, cloudMeta.anonKey]);

  // Load & subscribe to realtime updates when signed into Supabase
  useEffect(() => {
    if (!user || user.mode !== 'supabase' || !getSupabaseClient()) return;
    void refreshFromCloud();
    const unsub = subscribeToCloudPrograms(() => {
      void refreshFromCloud();
    });
    return unsub;
  }, [user?.id, user?.mode, refreshFromCloud]);

  const scheduleCloudSave = useCallback(
    (program: ProgramData) => {
      if (!user || user.mode !== 'supabase' || !getSupabaseClient()) {
        setSyncStatus('local');
        return;
      }
      setSyncStatus('syncing');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        void saveCloudProgram(program, user.id)
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }, 450);
    },
    [user]
  );

  const updateActiveProgram = useCallback(
    (updater: (prev: ProgramData) => ProgramData) => {
      setPrograms((prevList) => {
        const targetId = prevList.some((p) => p.config.id === activeProgramId)
          ? activeProgramId
          : prevList[0]?.config.id;
        let updatedProgram: ProgramData | null = null;
        const nextList = prevList.map((p) => {
          if (p.config.id !== targetId) return p;
          const next = updater(p);
          updatedProgram = {
            ...next,
            config: {
              ...next.config,
              updatedAt: new Date().toISOString(),
            },
          };
          return updatedProgram;
        });
        writeLocalPrograms(nextList);
        if (updatedProgram) scheduleCloudSave(updatedProgram);
        return nextList;
      });
    },
    [activeProgramId, scheduleCloudSave]
  );

  const createProgram = useCallback(
    (input: CreateBlankProgramInput) => {
      const created = createBlankProgram(input);
      setPrograms((prev) => {
        const next = [created, ...prev];
        writeLocalPrograms(next);
        return next;
      });
      setActiveProgramId(created.config.id);
      scheduleCloudSave(created);
      notify(`Đã tạo chương trình "${created.config.name}" (${created.config.code})`);
      return created;
    },
    [notify, scheduleCloudSave, setActiveProgramId]
  );

  const duplicateProgramStructure = useCallback(
    (sourceId: string, newName: string, newCode: string) => {
      const src = programs.find((p) => p.config.id === sourceId);
      if (!src) return null;
      const nowIso = new Date().toISOString();
      const clone: ProgramData = {
        ...JSON.parse(JSON.stringify(src)),
        config: {
          ...src.config,
          id: uid('prog'),
          name: newName.trim() || `${src.config.name} (Mùa mới)`,
          code: newCode.trim().toUpperCase() || `${src.config.code}2`,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        tasks: [],
        contentPosts: [],
        seedingPosts: [],
        busySchedule: {},
        liveUpdates: [],
        expenses: [],
        meetingMinutes: [],
      };
      setPrograms((prev) => {
        const next = [clone, ...prev];
        writeLocalPrograms(next);
        return next;
      });
      setActiveProgramId(clone.config.id);
      scheduleCloudSave(clone);
      notify(`Đã nhân bản cấu trúc sang "${clone.config.name}"`);
      return clone;
    },
    [notify, programs, scheduleCloudSave, setActiveProgramId]
  );

  const deleteProgram = useCallback(
    async (id: string) => {
      if (programs.length <= 1) {
        notify('Cần giữ lại ít nhất 1 chương trình trong workspace.', 'error');
        return;
      }
      const next = programs.filter((p) => p.config.id !== id);
      setPrograms(next);
      writeLocalPrograms(next);
      if (activeProgramId === id && next[0]) {
        setActiveProgramId(next[0].config.id);
      }
      if (user?.mode === 'supabase') {
        try {
          await deleteCloudProgram(id);
        } catch {
          notify('Không xóa được trên Cloud, đã xóa bản local.', 'error');
        }
      }
      notify('Đã xóa chương trình.');
    },
    [activeProgramId, notify, programs, setActiveProgramId, user?.mode]
  );

  const resetSampleProgram = useCallback(() => {
    const sample = createSampleProgram();
    setPrograms((prev) => {
      const exists = prev.some((p) => p.config.id === sample.config.id);
      const next = exists
        ? prev.map((p) => (p.config.id === sample.config.id ? sample : p))
        : [sample, ...prev];
      writeLocalPrograms(next);
      return next;
    });
    setActiveProgramId(sample.config.id);
    scheduleCloudSave(sample);
    notify('Đã khôi phục dữ liệu mẫu chuẩn.');
  }, [notify, scheduleCloudSave, setActiveProgramId]);

  const exportProgramJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(activeProgram, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ttkt-hub-${activeProgram.config.code.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Đã xuất file JSON sao lưu chương trình.');
  }, [activeProgram, notify]);

  const importProgramJson = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      try {
        const parsed = JSON.parse(rawJson) as ProgramData;
        if (!parsed?.config?.name || !parsed?.config?.code) {
          return { ok: false, message: 'File JSON không đúng định dạng chương trình TTKT Hub.' };
        }
        const imported: ProgramData = {
          ...parsed,
          config: {
            ...parsed.config,
            id: uid('prog'),
            updatedAt: new Date().toISOString(),
          },
        };
        setPrograms((prev) => {
          const next = [imported, ...prev];
          writeLocalPrograms(next);
          return next;
        });
        setActiveProgramId(imported.config.id);
        scheduleCloudSave(imported);
        notify(`Đã nhập chương trình "${imported.config.name}"`);
        return { ok: true, message: 'Nhập dữ liệu thành công!' };
      } catch {
        return { ok: false, message: 'Không đọc được JSON. Hãy kiểm tra lại nội dung file.' };
      }
    },
    [notify, scheduleCloudSave, setActiveProgramId]
  );

  const signInDemo = useCallback(
    (name: string, role: AuthUser['role'], email?: string) => {
      const cleanName = name.trim() || 'Thành viên TTKT';
      const fallbackEmail = `${cleanName.toLowerCase().replace(/\s+/g, '.') || 'member'}@ttkt.local`;
      const resolvedEmail = (email?.trim().toLowerCase() || fallbackEmail);
      const owner = isOwnerEmail(resolvedEmail);
      const demoUser: AuthUser = {
        id: uid('local-user'),
        email: resolvedEmail,
        name: cleanName,
        role: owner ? 'Leader' : role,
        mode: 'local',
        isOwner: owner,
      };
      setUser(demoUser);
      writeLocalUser(JSON.stringify(demoUser));
      setSyncStatus('local');
      notify(
        owner
          ? `Xin chào Chủ sở hữu ${demoUser.name}! Bạn có quyền truy cập Admin Console.`
          : `Xin chào ${demoUser.name}! Đang dùng chế độ Local Workspace.`
      );
    },
    [notify]
  );

  const switchDemoRole = useCallback(
    (role: AuthUser['role']) => {
      setUser((prev) => {
        if (!prev || prev.mode !== 'local') return prev;
        const next: AuthUser = { ...prev, role };
        writeLocalUser(JSON.stringify(next));
        return next;
      });
      notify(`Đã chuyển sang vai trò ${role}`, 'info');
    },
    [notify]
  );

  const signInSupabase = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; message: string }> => {
      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, message: 'Chưa cấu hình Supabase URL & Anon Key.' };
      }
      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return { ok: false, message: error.message };
      writeLocalUser(null);
      notify('Đăng nhập Cloud thành công!');
      return { ok: true, message: 'Đăng nhập thành công!' };
    },
    [notify]
  );

  const signUpSupabase = useCallback(
    async (email: string, password: string, name: string): Promise<{ ok: boolean; message: string }> => {
      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, message: 'Chưa cấu hình Supabase URL & Anon Key.' };
      }
      const { error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name.trim() || email.split('@')[0], role: 'Member' },
        },
      });
      if (error) return { ok: false, message: error.message };
      return {
        ok: true,
        message: 'Đăng ký thành công! Nếu Supabase bật xác nhận email, hãy kiểm tra hộp thư rồi đăng nhập.',
      };
    },
    []
  );

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    if (client && user?.mode === 'supabase') {
      await client.auth.signOut();
    }
    writeLocalUser(null);
    setUser(null);
    setSyncStatus(getSupabaseClient() ? 'syncing' : 'local');
  }, [user?.mode]);

  const configureSupabase = useCallback(
    async (url: string, anonKey: string): Promise<{ ok: boolean; message: string }> => {
      saveSupabaseConfig(url, anonKey);
      const nextMeta = getSupabaseConfig();
      setCloudMeta(nextMeta);
      if (nextMeta.source === 'none') {
        setSyncStatus('local');
        return { ok: true, message: 'Đã chuyển về chế độ Local Workspace.' };
      }
      const client = getSupabaseClient();
      if (!client) return { ok: false, message: 'URL hoặc Key không hợp lệ.' };
      try {
        const { error } = await client.from('ttkt_programs').select('id').limit(1);
        if (error) {
          setSyncStatus('error');
          return {
            ok: false,
            message: `Kết nối được Supabase nhưng chưa tìm thấy bảng ttkt_programs (${error.message}). Hãy chạy file supabase/schema.sql trong SQL Editor.`,
          };
        }
        setSyncStatus('synced');
        notify('Đã kết nối Supabase Cloud thành công!');
        return { ok: true, message: 'Kết nối Supabase & bảng ttkt_programs thành công!' };
      } catch (e) {
        setSyncStatus('error');
        return { ok: false, message: e instanceof Error ? e.message : 'Lỗi kết nối.' };
      }
    },
    [notify]
  );

  const notifications = useMemo(
    () => activeProgram.notifications || [],
    [activeProgram.notifications]
  );
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const pushNotification = useCallback(
    async (
      input: Omit<NotificationItem, 'id' | 'createdAt' | 'read' | 'emailStatus'> & { sendEmail?: boolean }
    ): Promise<NotificationItem> => {
      const { sendEmail = true, ...rest } = input;
      const dispatch = sendEmail
        ? await dispatchNotificationEmail(rest, activeProgram.config)
        : { emailStatus: 'skipped' as const, emailNote: 'Không gửi email' };

      const item: NotificationItem = {
        ...rest,
        id: uid('ntf'),
        createdAt: new Date().toISOString(),
        read: false,
        emailStatus: dispatch.emailStatus,
        emailNote: rest.emailNote || dispatch.emailNote,
      };

      updateActiveProgram((prev) => ({
        ...prev,
        notifications: [item, ...(prev.notifications || [])].slice(0, 100),
      }));

      return item;
    },
    [activeProgram.config, updateActiveProgram]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      updateActiveProgram((prev) => ({
        ...prev,
        notifications: (prev.notifications || []).map((n) =>
          n.id === id ? { ...n, read: true } : n
        ),
      }));
    },
    [updateActiveProgram]
  );

  const markAllNotificationsRead = useCallback(() => {
    updateActiveProgram((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) => ({ ...n, read: true })),
    }));
    notify('Đã đánh dấu đã đọc tất cả thông báo.', 'info');
  }, [notify, updateActiveProgram]);

  const clearNotifications = useCallback(() => {
    updateActiveProgram((prev) => ({
      ...prev,
      notifications: [],
    }));
    notify('Đã xóa lịch sử thông báo.', 'info');
  }, [notify, updateActiveProgram]);

  const runDeadlineScan = useCallback(
    async (showToast = true): Promise<number> => {
      const actor = user?.name || 'TTKT Hub Bot';
      const fresh = createDeadlineNotifications(activeProgram, actor);
      if (fresh.length === 0) {
        if (showToast) notify('Không có task sắp hết hạn / trễ hạn mới hôm nay.', 'info');
        return 0;
      }

      const enriched: NotificationItem[] = [];
      for (const n of fresh) {
        const res = await dispatchNotificationEmail(n, activeProgram.config);
        enriched.push({
          ...n,
          emailStatus: res.emailStatus,
          emailNote: n.emailNote ? `${n.emailNote} · ${res.emailNote}` : res.emailNote,
        });
      }

      updateActiveProgram((prev) => {
        const existingKeys = new Set(
          (prev.notifications || []).map((x) => x.dedupeKey).filter(Boolean)
        );
        const deduped = enriched.filter((x) => !x.dedupeKey || !existingKeys.has(x.dedupeKey));
        return {
          ...prev,
          notifications: [...deduped, ...(prev.notifications || [])].slice(0, 100),
        };
      });

      if (showToast) {
        notify(`Đã tạo ${enriched.length} nhắc hạn task hôm nay!`);
      }
      return enriched.length;
    },
    [activeProgram, notify, updateActiveProgram, user?.name]
  );

  const resendNotificationEmail = useCallback(
    async (id: string) => {
      const target = (activeProgram.notifications || []).find((n) => n.id === id);
      if (!target) return;
      const res = await dispatchNotificationEmail(target, activeProgram.config);
      updateActiveProgram((prev) => ({
        ...prev,
        notifications: (prev.notifications || []).map((n) =>
          n.id === id ? { ...n, emailStatus: res.emailStatus, emailNote: res.emailNote } : n
        ),
      }));
      notify(
        res.emailStatus === 'sent'
          ? `Đã gửi email tới ${target.recipientEmail}`
          : res.emailNote,
        res.emailStatus === 'sent' ? 'success' : 'info'
      );
    },
    [activeProgram.config, activeProgram.notifications, notify, updateActiveProgram]
  );

  const updateMemberBackupContact = useCallback(
    (
      memberId: string,
      patch: Pick<Member, 'backupContactName' | 'backupPhone' | 'backupEmail' | 'backupChannel' | 'backupNote'>
    ) => {
      updateActiveProgram((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m)),
      }));
      notify('Đã cập nhật liên lạc dự phòng thành công!');
    },
    [notify, updateActiveProgram]
  );

  // Auto-scan deadlines once per program per session after login
  const scannedProgramRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!user) return;
    const pid = activeProgram.config.id;
    if (scannedProgramRef.current.has(pid)) return;
    scannedProgramRef.current.add(pid);
    void runDeadlineScan(false);
  }, [activeProgram.config.id, runDeadlineScan, user]);

  const value: WorkspaceContextValue = {
    user,
    authLoading,
    programs,
    activeProgram,
    activeProgramId: activeProgram.config.id,
    syncStatus,
    cloudConfigured: cloudMeta.source !== 'none',
    cloudSource: cloudMeta.source,
    toast,
    notify,
    setActiveProgramId,
    updateActiveProgram,
    createProgram,
    duplicateProgramStructure,
    deleteProgram,
    resetSampleProgram,
    exportProgramJson,
    importProgramJson,
    signInDemo,
    switchDemoRole,
    isAdmin: isSuperAdmin(user),
    signInSupabase,
    signUpSupabase,
    signOut,
    configureSupabase,
    refreshFromCloud,
    notifications,
    unreadCount,
    pushNotification,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    runDeadlineScan,
    resendNotificationEmail,
    updateMemberBackupContact,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}

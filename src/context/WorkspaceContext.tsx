import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApprovalStatus,
  AuthUser,
  CloudMemberProfile,
  Member,
  NotificationItem,
  OnboardingProfileData,
  ProgramData,
  SyncStatus,
} from '../types/dashboard';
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
  saveCloudProgram,
  subscribeToCloudPrograms,
  writeActiveProgramId,
  writeLocalPrograms,
  writeLocalUser,
} from '../lib/storage';
import { getSupabaseClient, getSupabaseConfig, saveSupabaseConfig } from '../lib/supabase';
import {
  createDeadlineNotifications,
  dispatchNotificationEmail,
  getCoreReviewers,
  getNotificationUserKey,
  isNotificationDismissedByUser,
  isNotificationForUser,
  isNotificationReadByUser,
} from '../lib/notifications';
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
  isAdmin: boolean;
  signInSupabase: (email: string, password: string) => Promise<{ ok: boolean; message: string }>;
  signUpSupabase: (email: string, password: string, name: string) => Promise<{ ok: boolean; message: string }>;
  signInWithGoogle: () => Promise<{ ok: boolean; message: string }>;
  signOut: () => Promise<void>;
  configureSupabase: (url: string, anonKey: string) => Promise<{ ok: boolean; message: string }>;
  refreshFromCloud: () => Promise<void>;
  allNotifications: NotificationItem[];
  notifications: NotificationItem[];
  unreadCount: number;
  pushNotification: (
    input: Omit<NotificationItem, 'id' | 'createdAt' | 'read' | 'emailStatus'> & { sendEmail?: boolean }
  ) => Promise<NotificationItem>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  clearAllNotifications: () => void;
  runDeadlineScan: (showToast?: boolean) => Promise<number>;
  resendNotificationEmail: (id: string) => Promise<void>;
  updateMemberBackupContact: (
    memberId: string,
    patch: Pick<Member, 'backupContactName' | 'backupPhone' | 'backupEmail' | 'backupChannel' | 'backupNote'>
  ) => void;
  pendingProfiles: CloudMemberProfile[];
  coreReviewers: Member[];
  refreshPendingProfiles: () => Promise<void>;
  reloadCurrentUser: () => Promise<void>;
  submitJoinRequest: (input: {
    programId: string;
    programLabel?: string;
    fullName: string;
    onboarding: OnboardingProfileData;
  }) => Promise<{ ok: boolean; message: string }>;
  reviewMemberRegistration: (
    profile: CloudMemberProfile,
    decision: 'approved' | 'rejected',
    assignRole: AuthUser['role'],
    targetProgramId?: string,
    rejectionReason?: string
  ) => Promise<{ ok: boolean; message: string }>;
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

  const [user, setUser] = useState<AuthUser | null>(null);

  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [cloudMeta, setCloudMeta] = useState(() => getSupabaseConfig());
  const [pendingProfiles, setPendingProfiles] = useState<CloudMemberProfile[]>([]);
  const [coreCloudReviewers, setCoreCloudReviewers] = useState<Member[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    getSupabaseConfig().source !== 'none' ? 'syncing' : 'local'
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const userRef = useRef<AuthUser | null>(user);
  const programsRef = useRef<ProgramData[]>(programs);
  const activeProgramIdRef = useRef<string>(activeProgramId);
  const seenRegToastRef = useRef<Set<string>>(new Set());
  const signupNotifySentRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    programsRef.current = programs;
  }, [programs]);
  useEffect(() => {
    activeProgramIdRef.current = activeProgramId;
  }, [activeProgramId]);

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
    if (!user || user.mode !== 'supabase' || (!user.isOwner && user.approvalStatus !== 'approved')) {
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
      } else if (cloudList && cloudList.length === 0 && (user.isOwner || user.role === 'Leader')) {
        // Seed sample program into cloud on first login if table is empty (Leader/Owner only)
        const localCurrent = readLocalPrograms();
        const seed = localCurrent[0] || createSampleProgram();
        await saveCloudProgram(seed, user.id);
        setPrograms([seed]);
        writeLocalPrograms([seed]);
        setActiveProgramIdState(seed.config.id);
      }
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  }, [user]);

  const fetchAndSetCloudUser = useCallback(
    async (su: { id: string; email?: string; user_metadata?: unknown }) => {
      const client = getSupabaseClient();
      if (!client) return;
      const meta = su.user_metadata as { full_name?: string; role?: AuthUser['role'] } | undefined;
      let resolvedRole: AuthUser['role'] = 'Member';
      let resolvedName = meta?.full_name || su.email?.split('@')[0] || 'Thành viên';
      let resolvedIsOwner = isOwnerEmail(su.email);
      let resolvedApproval: ApprovalStatus = resolvedIsOwner ? 'approved' : 'pending';
      let resolvedRequestedProgramId: string | null = null;
      let resolvedOnboarding: OnboardingProfileData | null = null;
      let resolvedRejectionReason: string | null = null;

      try {
        const { data: profile } = await client
          .from('ttkt_profiles')
          .select(
            'full_name, role, is_owner, approval_status, requested_program_id, onboarding_data, rejection_reason'
          )
          .eq('id', su.id)
          .maybeSingle();
        if (profile) {
          if (profile.role && ['Leader', 'Vice-Leader', 'Member', 'Viewer'].includes(profile.role)) {
            resolvedRole = profile.role as AuthUser['role'];
          }
          if (profile.full_name) resolvedName = profile.full_name;
          if (profile.is_owner === true) resolvedIsOwner = true;
          if (resolvedIsOwner) {
            resolvedApproval = 'approved';
          } else if (
            profile.approval_status &&
            ['pending', 'approved', 'rejected'].includes(profile.approval_status)
          ) {
            resolvedApproval = profile.approval_status as ApprovalStatus;
          }
          resolvedRequestedProgramId = (profile.requested_program_id as string | null) || null;
          resolvedOnboarding = (profile.onboarding_data as OnboardingProfileData | null) || null;
          resolvedRejectionReason = (profile.rejection_reason as string | null) || null;
        }
      } catch {
        // Fallback if columns not yet migrated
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
            if (profile.is_owner === true) {
              resolvedIsOwner = true;
              resolvedApproval = 'approved';
            }
          }
        } catch {
          // ignore
        }
      }

      const nextUser: AuthUser = {
        id: su.id,
        email: su.email || '',
        name: resolvedName,
        role: resolvedIsOwner ? 'Leader' : resolvedRole,
        mode: 'supabase',
        isOwner: resolvedIsOwner,
        approvalStatus: resolvedApproval,
        requestedProgramId: resolvedRequestedProgramId,
        onboardingData: resolvedOnboarding,
        rejectionReason: resolvedRejectionReason,
      };

      setUser((prev) => {
        if (
          prev &&
          prev.id === nextUser.id &&
          prev.email === nextUser.email &&
          prev.name === nextUser.name &&
          prev.role === nextUser.role &&
          prev.mode === nextUser.mode &&
          Boolean(prev.isOwner) === Boolean(nextUser.isOwner) &&
          prev.approvalStatus === nextUser.approvalStatus &&
          (prev.requestedProgramId || null) === (nextUser.requestedProgramId || null) &&
          (prev.rejectionReason || null) === (nextUser.rejectionReason || null) &&
          JSON.stringify(prev.onboardingData || null) === JSON.stringify(nextUser.onboardingData || null)
        ) {
          return prev;
        }
        if (prev && prev.id === nextUser.id && prev.role !== nextUser.role) {
          notify(`Vai trò tài khoản của bạn đã được cập nhật thành ${nextUser.role}.`, 'info');
        }
        return nextUser;
      });
    },
    [notify]
  );

  const reloadCurrentUser = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) return;
    const current = userRef.current;
    if (current?.id && current.mode === 'supabase') {
      try {
        const { data: profile, error } = await client
          .from('ttkt_profiles')
          .select(
            'full_name, role, is_owner, approval_status, requested_program_id, onboarding_data, rejection_reason'
          )
          .eq('id', current.id)
          .maybeSingle();
        if (!error && profile) {
          const nextIsOwner = profile.is_owner === true || isOwnerEmail(current.email);
          const nextRole: AuthUser['role'] = nextIsOwner
            ? 'Leader'
            : ['Leader', 'Vice-Leader', 'Member', 'Viewer'].includes(profile.role)
            ? (profile.role as AuthUser['role'])
            : current.role;
          const nextApproval: ApprovalStatus = nextIsOwner
            ? 'approved'
            : ['pending', 'approved', 'rejected'].includes(profile.approval_status)
            ? (profile.approval_status as ApprovalStatus)
            : current.approvalStatus || 'pending';
          const nextName = profile.full_name || current.name;
          const nextReqProg = (profile.requested_program_id as string | null) || null;
          const nextOb = (profile.onboarding_data as OnboardingProfileData | null) || null;
          const nextRej = (profile.rejection_reason as string | null) || null;

          setUser((prev) => {
            if (
              prev &&
              prev.id === current.id &&
              prev.role === nextRole &&
              prev.name === nextName &&
              Boolean(prev.isOwner) === nextIsOwner &&
              prev.approvalStatus === nextApproval &&
              (prev.requestedProgramId || null) === nextReqProg &&
              (prev.rejectionReason || null) === nextRej &&
              JSON.stringify(prev.onboardingData || null) === JSON.stringify(nextOb)
            ) {
              return prev;
            }
            if (prev && prev.id === current.id && prev.role !== nextRole) {
              notify(`Vai trò tài khoản của bạn đã được cập nhật thành ${nextRole}.`, 'info');
            }
            return {
              id: current.id,
              email: current.email,
              name: nextName,
              role: nextRole,
              mode: 'supabase',
              isOwner: nextIsOwner,
              approvalStatus: nextApproval,
              requestedProgramId: nextReqProg,
              onboardingData: nextOb,
              rejectionReason: nextRej,
            };
          });
          return;
        }
      } catch {
        // fall through to auth session lookup
      }
    }
    const { data } = await client.auth.getSession();
    if (data?.session?.user) {
      await fetchAndSetCloudUser(data.session.user);
    }
  }, [fetchAndSetCloudUser, notify]);

  // Check Supabase auth session on mount / config change (clear any legacy local demo user)
  useEffect(() => {
    writeLocalUser(null);
    const client = getSupabaseClient();
    if (!client) {
      setAuthLoading(false);
      setSyncStatus('local');
      return;
    }

    let mounted = true;
    void client.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      if (data.session?.user) {
        await fetchAndSetCloudUser(data.session.user);
      }
      if (mounted) setAuthLoading(false);
    });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        void fetchAndSetCloudUser(session.user);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [cloudMeta.url, cloudMeta.anonKey, fetchAndSetCloudUser]);

  const isApprovedCloudUser =
    Boolean(user) &&
    user?.mode === 'supabase' &&
    Boolean(user.isOwner || user.approvalStatus === 'approved');

  const canReviewCloudProfiles =
    isApprovedCloudUser &&
    Boolean(user?.isOwner || user?.role === 'Leader' || user?.role === 'Vice-Leader');

  const refreshPendingProfiles = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client || !canReviewCloudProfiles) {
      setPendingProfiles([]);
      return;
    }
    try {
      const { data, error } = await client
        .from('ttkt_profiles')
        .select(
          'id, email, full_name, role, is_owner, approval_status, requested_program_id, onboarding_data, rejection_reason, updated_at'
        )
        .eq('approval_status', 'pending')
        .order('updated_at', { ascending: false });
      if (!error && data) {
        setPendingProfiles(data as CloudMemberProfile[]);
      }
    } catch {
      // ignore if table/columns unavailable
    }
  }, [canReviewCloudProfiles]);

  const refreshCoreCloudReviewers = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client || !isApprovedCloudUser) {
      setCoreCloudReviewers([]);
      return;
    }
    try {
      const { data, error } = await client
        .from('ttkt_profiles')
        .select('id, email, full_name, role, is_owner, approval_status, onboarding_data')
        .or('is_owner.eq.true,and(approval_status.eq.approved,role.in.(Leader,Vice-Leader))');
      if (!error && data) {
        const mapped: Member[] = (
          data as {
            id: string;
            email?: string | null;
            full_name?: string | null;
            role?: AuthUser['role'];
            is_owner?: boolean;
            onboarding_data?: OnboardingProfileData | null;
          }[]
        ).map((row) => {
          const ob = row.onboarding_data || {};
          const role: Member['role'] = row.is_owner
            ? 'Leader'
            : row.role === 'Vice-Leader'
            ? 'Vice-Leader'
            : 'Leader';
          return {
            id: `cloud-${row.id}`,
            fullName: (row.full_name || row.email?.split('@')[0] || 'Leader').trim(),
            nickname: ob.nickname || '',
            classUnit: ob.classUnit || '',
            dob: '',
            studentId: ob.studentId || '',
            phone: ob.phone || '',
            email: (row.email || '').trim(),
            socialLink: ob.socialLink || '',
            role,
            track: ob.track || 'Truyền thông',
            skills: ob.skills || [],
            backupChannel: ob.backupChannel || '',
            backupPhone: ob.backupPhone || '',
            backupEmail: ob.backupEmail || '',
          };
        });
        setCoreCloudReviewers(mapped);
      }
    } catch {
      // ignore
    }
  }, [isApprovedCloudUser]);

  const coreReviewers = useMemo(() => {
    const merged: Member[] = [];
    const seen = new Set<string>();
    const addUnique = (m: Member) => {
      const emailKey = m.email?.trim().toLowerCase();
      const nameKey = m.fullName?.trim().toLowerCase();
      if (!emailKey && !nameKey) return;
      const key = emailKey ? `e:${emailKey}` : `n:${nameKey}`;
      if (seen.has(key)) return;
      if (emailKey && nameKey && seen.has(`n:${nameKey}`)) return;
      seen.add(key);
      if (nameKey) seen.add(`n:${nameKey}`);
      merged.push(m);
    };

    getCoreReviewers(activeProgram.members).forEach(addUnique);
    coreCloudReviewers.forEach(addUnique);

    if (user && (user.isOwner || user.role === 'Leader' || user.role === 'Vice-Leader')) {
      addUnique({
        id: `user-${user.id}`,
        fullName: user.name || user.email.split('@')[0] || 'Leader',
        nickname: '',
        classUnit: '',
        dob: '',
        studentId: '',
        phone: '',
        email: user.email || '',
        socialLink: '',
        role: user.isOwner ? 'Leader' : user.role === 'Vice-Leader' ? 'Vice-Leader' : 'Leader',
        track: 'Truyền thông',
        skills: [],
      });
    }
    return merged;
  }, [activeProgram.members, coreCloudReviewers, user]);

  // Load & subscribe to realtime program updates ONLY for approved cloud users
  useEffect(() => {
    if (!isApprovedCloudUser || !getSupabaseClient()) return;
    void refreshFromCloud();
    void refreshCoreCloudReviewers();
    const unsub = subscribeToCloudPrograms(() => {
      void refreshFromCloud();
      void reloadCurrentUser();
    });
    return unsub;
  }, [isApprovedCloudUser, refreshCoreCloudReviewers, refreshFromCloud, reloadCurrentUser]);

  // 4-layer live sync for Cloud user profile/role:
  // (1) Dedicated self-row Realtime UPDATE channel for ALL Cloud users
  // (2) All-profiles Realtime channel for Leaders/approved reviewers
  // (3) Window focus / tab visibilitychange reload
  // (4) Gentle 15s visible-tab polling fallback (no re-render when unchanged)
  const userId = user?.id;
  const userMode = user?.mode;
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client || !userId || userMode !== 'supabase') return;

    const applySelfPayload = (payload: { new?: unknown }) => {
      const row = payload?.new as {
        id?: string;
        role?: string;
        is_owner?: boolean;
        approval_status?: string;
        full_name?: string;
        rejection_reason?: string | null;
      } | null;
      if (row && row.id === userId) {
        setUser((prev) => {
          if (!prev || prev.id !== userId) return prev;
          const nextIsOwner = row.is_owner === true || Boolean(prev.isOwner);
          const nextRole: AuthUser['role'] = nextIsOwner
            ? 'Leader'
            : row.role && ['Leader', 'Vice-Leader', 'Member', 'Viewer'].includes(row.role)
            ? (row.role as AuthUser['role'])
            : prev.role;
          const nextApproval: ApprovalStatus = nextIsOwner
            ? 'approved'
            : row.approval_status && ['pending', 'approved', 'rejected'].includes(row.approval_status)
            ? (row.approval_status as ApprovalStatus)
            : prev.approvalStatus || 'pending';
          const nextName = row.full_name || prev.name;
          const nextRejection = row.rejection_reason ?? prev.rejectionReason ?? null;
          if (
            prev.role === nextRole &&
            prev.approvalStatus === nextApproval &&
            prev.name === nextName &&
            prev.rejectionReason === nextRejection &&
            Boolean(prev.isOwner) === nextIsOwner
          ) {
            return prev;
          }
          if (prev.approvalStatus === 'approved' && nextApproval === 'rejected') {
            notify(
              nextRejection || 'Quyền truy cập dashboard của bạn đã bị thu hồi.',
              'error'
            );
          } else if (prev.role !== nextRole) {
            notify(`Vai trò tài khoản của bạn đã được cập nhật thành ${nextRole}.`, 'info');
          }
          return {
            ...prev,
            role: nextRole,
            isOwner: nextIsOwner,
            approvalStatus: nextApproval,
            name: nextName,
            rejectionReason: nextRejection,
          };
        });
      }
      void reloadCurrentUser();
    };

    const selfChannel = client
      .channel(`ttkt_profiles_self_${userId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'ttkt_profiles', filter: `id=eq.${userId}` },
        applySelfPayload
      )
      .subscribe();

    const extraChannel =
      canReviewCloudProfiles || isApprovedCloudUser
        ? client
            .channel(`ttkt_profiles_watch_${userId}`)
            .on(
              'postgres_changes',
              { event: '*', schema: 'public', table: 'ttkt_profiles' },
              (payload) => {
                if (canReviewCloudProfiles) void refreshPendingProfiles();
                if (isApprovedCloudUser) void refreshCoreCloudReviewers();
                const newRow = payload?.new as {
                  id?: string;
                  email?: string;
                  full_name?: string | null;
                  approval_status?: string | null;
                  requested_program_id?: string | null;
                  onboarding_data?: OnboardingProfileData | null;
                } | null;
                const changedId = newRow?.id;
                if (changedId === userId) {
                  applySelfPayload(payload);
                  return;
                }
                if (
                  canReviewCloudProfiles &&
                  changedId &&
                  newRow?.approval_status === 'pending'
                ) {
                  const currUser = userRef.current;
                  const currEmail = (currUser?.email || '').trim().toLowerCase();
                  const reqProgId = (newRow.requested_program_id || '').trim();
                  const submittedAt = (newRow.onboarding_data?.submittedAt || '').trim();
                  const isInsert = payload.eventType === 'INSERT';
                  const isJoinUpdate =
                    payload.eventType === 'UPDATE' && Boolean(reqProgId && submittedAt);

                  const isOwnerViewer = Boolean(currUser?.isOwner);
                  const isLeaderOfTargetProgram = Boolean(
                    reqProgId &&
                      (programsRef.current.some(
                        (p) =>
                          p.config.id === reqProgId &&
                          p.members.some(
                            (m) =>
                              m.role === 'Leader' &&
                              currEmail &&
                              m.email.trim().toLowerCase() === currEmail
                          )
                      ) ||
                        (currUser?.role === 'Leader' &&
                          reqProgId === activeProgramIdRef.current))
                  );

                  const shouldToast =
                    (isOwnerViewer && (isInsert || isJoinUpdate)) ||
                    (!isOwnerViewer && isLeaderOfTargetProgram && (isInsert || isJoinUpdate));

                  if (shouldToast) {
                    const toastKey = `${changedId}:${reqProgId || 'acct'}:${submittedAt || payload.eventType}`;
                    if (!seenRegToastRef.current.has(toastKey)) {
                      seenRegToastRef.current.add(toastKey);
                      const displayName =
                        (newRow.full_name || '').trim() ||
                        (newRow.email || '').trim() ||
                        'Thành viên mới';
                      notify(
                        reqProgId
                          ? `Có thành viên mới xin gia nhập team: ${displayName}!`
                          : `Có tài khoản mới vừa đăng ký: ${displayName}!`,
                        'info'
                      );
                    }
                  }
                }
              }
            )
            .subscribe()
        : null;

    const handleWake = () => {
      if (document.visibilityState === 'visible') {
        void reloadCurrentUser();
        if (isApprovedCloudUser) void refreshFromCloud();
      }
    };
    window.addEventListener('focus', handleWake);
    document.addEventListener('visibilitychange', handleWake);

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void reloadCurrentUser();
      }
    }, 15000);

    return () => {
      window.removeEventListener('focus', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
      window.clearInterval(pollTimer);
      void client.removeChannel(selfChannel);
      if (extraChannel) void client.removeChannel(extraChannel);
    };
  }, [
    canReviewCloudProfiles,
    isApprovedCloudUser,
    notify,
    refreshCoreCloudReviewers,
    refreshFromCloud,
    refreshPendingProfiles,
    reloadCurrentUser,
    userId,
    userMode,
  ]);

  const scheduleCloudSave = useCallback(
    (program: ProgramData) => {
      if (!user || user.mode !== 'supabase' || !getSupabaseClient()) {
        setSyncStatus('local');
        return;
      }
      if (!user.isOwner && user.approvalStatus !== 'approved') return;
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
      if (user) {
        const creatorMember: Member = {
          id: uid('m'),
          fullName: user.name || user.email.split('@')[0] || 'Leader',
          nickname: '',
          classUnit: '',
          dob: '',
          studentId: '',
          phone: '',
          email: user.email || '',
          socialLink: '',
          role: user.isOwner ? 'Leader' : user.role === 'Viewer' ? 'Support' : user.role,
          track: 'Truyền thông',
          skills: [],
        };
        created.members = [creatorMember, ...created.members];
      }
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
    [notify, scheduleCloudSave, setActiveProgramId, user]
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
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: { full_name: name.trim() || email.split('@')[0], role: 'Member' },
        },
      });
      if (error) return { ok: false, message: error.message };
      void fetch('/api/notify-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'account_created',
          userId: data?.user?.id,
          email: email.trim(),
          fullName: name.trim() || email.split('@')[0],
          authMethod: 'email',
        }),
      }).catch(() => undefined);
      return {
        ok: true,
        message: 'Đăng ký thành công! Nếu Supabase bật xác nhận email, hãy kiểm tra hộp thư rồi đăng nhập.',
      };
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, message: 'Chưa cấu hình Supabase URL & Anon Key.' };
    }
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      const raw = error.message || '';
      if (/not enabled|unsupported provider/i.test(raw)) {
        return {
          ok: false,
          message:
            'Chưa bật Google Login trên Supabase (Authentication → Providers → Google). Bạn vẫn có thể đăng nhập bằng Email/Mật khẩu.',
        };
      }
      return { ok: false, message: raw };
    }
    return { ok: true, message: 'Đang chuyển tới trang đăng nhập Google...' };
  }, []);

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

  const allNotifications = useMemo(
    () => activeProgram.notifications || [],
    [activeProgram.notifications]
  );

  // Strict per-user notification scoping: each member only sees notifications addressed to them
  const notifications = useMemo(
    () =>
      allNotifications
        .filter((n) => isNotificationForUser(n, user) && !isNotificationDismissedByUser(n, user))
        .map((n) => ({
          ...n,
          read: isNotificationReadByUser(n, user),
        })),
    [allNotifications, user]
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
        readBy: [],
        dismissedBy: [],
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
      const userKey = getNotificationUserKey(user);
      if (!userKey) return;
      updateActiveProgram((prev) => ({
        ...prev,
        notifications: (prev.notifications || []).map((n) => {
          if (n.id !== id) return n;
          const prevReadBy = Array.isArray(n.readBy) ? n.readBy : [];
          if (prevReadBy.includes(userKey)) return n;
          return { ...n, readBy: [...prevReadBy, userKey] };
        }),
      }));
    },
    [updateActiveProgram, user]
  );

  const markAllNotificationsRead = useCallback(() => {
    const userKey = getNotificationUserKey(user);
    if (!userKey) return;
    updateActiveProgram((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) => {
        if (!isNotificationForUser(n, user)) return n;
        const prevReadBy = Array.isArray(n.readBy) ? n.readBy : [];
        if (prevReadBy.includes(userKey)) return n;
        return { ...n, readBy: [...prevReadBy, userKey] };
      }),
    }));
    notify('Đã đánh dấu đã đọc tất cả thông báo của bạn.', 'info');
  }, [notify, updateActiveProgram, user]);

  const clearNotifications = useCallback(() => {
    const userKey = getNotificationUserKey(user);
    if (!userKey) return;
    updateActiveProgram((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) => {
        if (!isNotificationForUser(n, user)) return n;
        const prevDismissed = Array.isArray(n.dismissedBy) ? n.dismissedBy : [];
        if (prevDismissed.includes(userKey)) return n;
        return { ...n, dismissedBy: [...prevDismissed, userKey] };
      }),
    }));
    notify('Đã dọn hộp thông báo của bạn.', 'info');
  }, [notify, updateActiveProgram, user]);

  const clearAllNotifications = useCallback(() => {
    updateActiveProgram((prev) => ({
      ...prev,
      notifications: [],
    }));
    notify('Đã xóa toàn bộ nhật ký thông báo hệ thống.', 'info');
  }, [notify, updateActiveProgram]);

  const runDeadlineScan = useCallback(
    async (showToast = true): Promise<number> => {
      const scannedProgramId = activeProgram.config.id;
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
        if (prev.config.id !== scannedProgramId) return prev;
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

  const submitJoinRequest = useCallback(
    async (input: {
      programId: string;
      programLabel?: string;
      fullName: string;
      onboarding: OnboardingProfileData;
    }): Promise<{ ok: boolean; message: string }> => {
      const client = getSupabaseClient();
      if (!client || !user) {
        return { ok: false, message: 'Chưa kết nối tài khoản Cloud.' };
      }
      const enrichedOnboarding: OnboardingProfileData = {
        ...input.onboarding,
        signupNotifiedAt:
          user.onboardingData?.signupNotifiedAt || input.onboarding.signupNotifiedAt,
        submittedAt: new Date().toISOString(),
      };
      const { error } = await client.rpc('submit_join_request', {
        p_program_id: input.programId,
        p_full_name: input.fullName.trim(),
        p_onboarding: enrichedOnboarding,
      });
      if (error) {
        return { ok: false, message: error.message };
      }
      await reloadCurrentUser();

      // Best-effort server-side notification to program Leaders + Owner (Email + Bell Notification)
      void fetch('/api/notify-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'join_request',
          userId: user.id,
          email: user.email,
          fullName: input.fullName.trim(),
          programId: input.programId,
          programLabel: input.programLabel,
          onboarding: enrichedOnboarding,
        }),
      }).catch(() => undefined);

      notify('Đã gửi hồ sơ đăng ký! Chờ Leader duyệt để vào workspace.');
      return { ok: true, message: 'Đã gửi hồ sơ thành công!' };
    },
    [notify, reloadCurrentUser, user]
  );

  const reviewMemberRegistration = useCallback(
    async (
      profile: CloudMemberProfile,
      decision: 'approved' | 'rejected',
      assignRole: AuthUser['role'],
      targetProgramId?: string,
      rejectionReason?: string
    ): Promise<{ ok: boolean; message: string }> => {
      const client = getSupabaseClient();
      if (!client || !user) {
        return { ok: false, message: 'Chưa kết nối tài khoản Cloud.' };
      }

      const { error } = await client.rpc('review_member_registration', {
        p_user_id: profile.id,
        p_status: decision,
        p_role: assignRole,
        p_reason: rejectionReason?.trim() || null,
      });
      if (error) {
        notify(`Không xử lý được: ${error.message}`, 'error');
        return { ok: false, message: error.message };
      }

      let targetProg: ProgramData | undefined;
      if (decision === 'approved') {
        const chosenId = targetProgramId || profile.requested_program_id || activeProgram.config.id;
        targetProg = programs.find((p) => p.config.id === chosenId) || programs[0];
        if (targetProg) {
          const ob = profile.onboarding_data || {};
          const emailLower = (profile.email || '').trim().toLowerCase();
          const memberRole: Member['role'] = assignRole === 'Viewer' ? 'Support' : assignRole;
          const existing = targetProg.members.find(
            (m) => emailLower && m.email.trim().toLowerCase() === emailLower
          );
          const syncedMember: Member = existing
            ? {
                ...existing,
                fullName: profile.full_name || existing.fullName,
                nickname: ob.nickname || existing.nickname,
                classUnit: ob.classUnit || existing.classUnit,
                studentId: ob.studentId || existing.studentId,
                phone: ob.phone || existing.phone,
                email: profile.email || existing.email,
                socialLink: ob.socialLink || existing.socialLink,
                role: memberRole,
                track: ob.track || existing.track,
                skills: ob.skills && ob.skills.length > 0 ? ob.skills : existing.skills,
                backupContactName: ob.backupContactName || existing.backupContactName,
                backupChannel: ob.backupChannel || existing.backupChannel,
                backupPhone: ob.backupPhone || existing.backupPhone,
                backupEmail: ob.backupEmail || existing.backupEmail,
              }
            : {
                id: uid('m'),
                fullName: profile.full_name || profile.email.split('@')[0] || 'Thành viên mới',
                nickname: ob.nickname || '',
                classUnit: ob.classUnit || '',
                dob: '',
                studentId: ob.studentId || '',
                phone: ob.phone || '',
                email: profile.email || '',
                socialLink: ob.socialLink || '',
                role: memberRole,
                track: ob.track || 'Truyền thông',
                skills: ob.skills || [],
                backupContactName: ob.backupContactName || '',
                backupChannel: ob.backupChannel || '',
                backupPhone: ob.backupPhone || '',
                backupEmail: ob.backupEmail || '',
              };

          const updatedTarget: ProgramData = {
            ...targetProg,
            config: {
              ...targetProg.config,
              updatedAt: new Date().toISOString(),
            },
            members: existing
              ? targetProg.members.map((m) => (m.id === existing.id ? syncedMember : m))
              : [...targetProg.members, syncedMember],
          };

          setPrograms((prev) => {
            const next = prev.map((p) => (p.config.id === updatedTarget.config.id ? updatedTarget : p));
            writeLocalPrograms(next);
            return next;
          });
          try {
            await saveCloudProgram(updatedTarget, user.id);
          } catch {
            notify('Đã duyệt tài khoản nhưng chưa lưu được vào danh sách Nhân sự Cloud.', 'error');
          }
        }

        if (assignRole !== 'Viewer' && profile.email && profile.email.includes('@')) {
          const progLabel = targetProg ? `[${targetProg.config.code}] ${targetProg.config.name}` : 'TTKT Hub';
          const subject = `[TTKT Hub] Tài khoản của bạn đã được duyệt vào ${targetProg?.config.code || 'team'}!`;
          const text = [
            `Chào ${profile.full_name || 'bạn'},`,
            ``,
            `Tài khoản của bạn đã được ${user.name} duyệt tham gia chương trình ${progLabel}.`,
            `Vai trò: ${assignRole}.`,
            ``,
            `Hãy truy cập lại website TTKT Hub để xem nhiệm vụ và thông tin team nhé!`,
          ].join('\n');
          void fetch('/api/send-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: [profile.email],
              subject,
              text,
              senderName: 'TTKT Hub',
            }),
          }).catch(() => undefined);
        }
      }

      await refreshPendingProfiles();
      const msg =
        decision === 'approved'
          ? `Đã duyệt ${profile.full_name || profile.email} & đồng bộ vào ${targetProg?.config.code || 'nhân sự'}!`
          : `Đã từ chối hồ sơ của ${profile.full_name || profile.email}.`;
      notify(msg, decision === 'approved' ? 'success' : 'info');
      return { ok: true, message: msg };
    },
    [activeProgram.config.id, notify, programs, refreshPendingProfiles, user]
  );

  // Auto-notify Owner once for first-time pending cloud accounts (e.g. Google OAuth signups)
  useEffect(() => {
    if (!user) return;
    if (user.mode !== 'supabase' || user.isOwner || user.approvalStatus !== 'pending') return;
    if (user.onboardingData?.signupNotifiedAt || user.onboardingData?.submittedAt) return;
    if (signupNotifySentRef.current.has(user.id)) return;
    signupNotifySentRef.current.add(user.id);
    void fetch('/api/notify-registration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'account_created',
        userId: user.id,
        email: user.email,
        fullName: user.name,
        authMethod: 'google',
      }),
    }).catch(() => undefined);
  }, [user]);

  // Auto-scan deadlines once per program per session after login (wait for cloud sync)
  const scannedProgramRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!user || user.role === 'Viewer') return;
    if (user.mode === 'supabase' && !user.isOwner && user.approvalStatus !== 'approved') return;
    if (user.mode === 'supabase' && syncStatus !== 'synced') return;
    const pid = activeProgram.config.id;
    if (scannedProgramRef.current.has(pid)) return;
    scannedProgramRef.current.add(pid);
    void runDeadlineScan(false);
  }, [activeProgram.config.id, runDeadlineScan, syncStatus, user]);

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
    isAdmin: isSuperAdmin(user),
    signInSupabase,
    signUpSupabase,
    signInWithGoogle,
    signOut,
    configureSupabase,
    refreshFromCloud,
    allNotifications,
    notifications,
    unreadCount,
    pushNotification,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    clearAllNotifications,
    runDeadlineScan,
    resendNotificationEmail,
    updateMemberBackupContact,
    pendingProfiles,
    coreReviewers,
    refreshPendingProfiles,
    reloadCurrentUser,
    submitJoinRequest,
    reviewMemberRegistration,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}

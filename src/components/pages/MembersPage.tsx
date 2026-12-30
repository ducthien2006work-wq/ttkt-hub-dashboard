import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldPlus,
  Trash2,
  Upload,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  AuthUser,
  CloudMemberProfile,
  CrossFollowItem,
  Member,
  MemberRole,
} from '../../types/dashboard';
import { getInitials, safeUrl, uid } from '../../lib/utils';
import { getPermissions } from '../../lib/permissions';
import { isOwnerEmail } from '../../lib/admin';
import { getSupabaseClient } from '../../lib/supabase';
import { exportMembersCsv } from '../../lib/csv';
import { ImportCsvModal } from '../ImportCsvModal';
import {
  Badge,
  EmptyState,
  Modal,
  SectionHeader,
  inputCls,
  labelCls,
  primaryBtnCls,
  secondaryBtnCls,
} from '../ui/Modal';

const emptyMember = (): Member => ({
  id: '',
  fullName: '',
  nickname: '',
  classUnit: '',
  dob: '',
  studentId: '',
  phone: '',
  email: '',
  socialLink: '',
  role: 'Member',
  track: 'Truyền thông',
  skills: [],
});

const emptyCross = (defaultTeam = ''): CrossFollowItem => ({
  id: '',
  externalTeam: defaultTeam,
  picNames: [],
  coreSupport: '',
  contactNote: '',
  groupLink: '',
});

export const MembersPage: React.FC = () => {
  const {
    user,
    isAdmin,
    programs,
    activeProgram,
    updateActiveProgram,
    updateMemberBackupContact,
    pendingProfiles,
    refreshPendingProfiles,
    reviewMemberRegistration,
    reloadCurrentUser,
    notify,
  } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { members, crossFollow, config } = activeProgram;
  const [importOpen, setImportOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [reviewRoleMap, setReviewRoleMap] = useState<Record<string, AuthUser['role']>>({});
  const [reviewProgMap, setReviewProgMap] = useState<Record<string, string>>({});
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);
  const [backupMemberId, setBackupMemberId] = useState('');
  const [backupForm, setBackupForm] = useState({
    backupContactName: '',
    backupPhone: '',
    backupEmail: '',
    backupChannel: '',
    backupNote: '',
  });

  const openMyBackupModal = (preferredId?: string) => {
    const uEmail = (user?.email || '').trim().toLowerCase();
    const uName = (user?.name || '').trim().toLowerCase();
    const matchedSelf =
      (uEmail && members.find((m) => m.email.trim().toLowerCase() === uEmail)) ||
      (uName && members.find((m) => m.fullName.trim().toLowerCase() === uName)) ||
      undefined;
    const matched = perms.isCore
      ? (preferredId && members.find((m) => m.id === preferredId)) || matchedSelf || members[0]
      : matchedSelf;
    if (!matched) {
      notify(
        perms.isCore
          ? 'Chưa có thành viên nào trong danh sách.'
          : 'Chưa tìm thấy hồ sơ thành viên của bạn trong danh sách.',
        'info'
      );
      return;
    }
    setBackupMemberId(matched.id);
    setBackupForm({
      backupContactName: matched.backupContactName || '',
      backupPhone: matched.backupPhone || '',
      backupEmail: matched.backupEmail || '',
      backupChannel: matched.backupChannel || '',
      backupNote: matched.backupNote || '',
    });
    setBackupModalOpen(true);
  };

  const handleBackupMemberChange = (id: string) => {
    setBackupMemberId(id);
    const m = members.find((x) => x.id === id);
    setBackupForm({
      backupContactName: m?.backupContactName || '',
      backupPhone: m?.backupPhone || '',
      backupEmail: m?.backupEmail || '',
      backupChannel: m?.backupChannel || '',
      backupNote: m?.backupNote || '',
    });
  };

  const saveMyBackup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!backupMemberId) return;
    updateMemberBackupContact(backupMemberId, backupForm);
    setBackupModalOpen(false);
  };

  const [subTab, setSubTab] = useState<'members' | 'cross' | 'pending'>('members');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member>(emptyMember());

  const [crossModalOpen, setCrossModalOpen] = useState(false);
  const [editingCross, setEditingCross] = useState<CrossFollowItem>(emptyCross());

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== 'ALL' && m.role !== roleFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.nickname.toLowerCase().includes(q) ||
        m.classUnit.toLowerCase().includes(q) ||
        m.studentId.toLowerCase().includes(q)
      );
    });
  }, [members, search, roleFilter]);

  const openAddMember = () => {
    setEditingMember(emptyMember());
    setMemberModalOpen(true);
  };

  const isSelfMember = (m: Member): boolean => {
    const uEmail = (user?.email || '').trim().toLowerCase();
    const mEmail = (m.email || '').trim().toLowerCase();
    if (uEmail && mEmail) return uEmail === mEmail;
    const uName = (user?.name || '').trim().toLowerCase();
    const mName = (m.fullName || '').trim().toLowerCase();
    return Boolean(!mEmail && uName && mName && uName === mName);
  };

  const selfMember = useMemo(
    () => members.find((m) => isSelfMember(m)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [members, user?.email, user?.name]
  );

  const canEditMember = (m: Member): boolean =>
    perms.canManageMembers || (perms.canContribute && isSelfMember(m));

  const openEditMember = (m: Member) => {
    if (!canEditMember(m)) {
      notify('Bạn chỉ có thể chỉnh sửa hồ sơ của chính mình.', 'error');
      return;
    }
    setEditingMember({ ...m });
    setMemberModalOpen(true);
  };

  const saveMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember.fullName.trim()) return;
    const prevMember = editingMember.id
      ? members.find((m) => m.id === editingMember.id)
      : undefined;

    if (!perms.canManageMembers) {
      if (!perms.canContribute || !prevMember || !isSelfMember(prevMember)) {
        notify('Bạn chỉ có thể chỉnh sửa thông tin của chính mình.', 'error');
        return;
      }
    }

    const resolvedRole: MemberRole = perms.canAssignRoles
      ? editingMember.role
      : prevMember?.role || 'Member';

    const resolvedEmail = perms.canManageMembers
      ? editingMember.email.trim()
      : (prevMember?.email || user?.email || '').trim();

    const targetEmail = (resolvedEmail || prevMember?.email || '').trim().toLowerCase();
    const userEmail = (user?.email || '').trim().toLowerCase();
    const isTargetSelf = Boolean(
      (userEmail && targetEmail && targetEmail === userEmail) ||
        (prevMember && isSelfMember(prevMember))
    );
    const isTargetOwner = isOwnerEmail(targetEmail);
    const prevRole: MemberRole = prevMember?.role || editingMember.role;
    const roleChanged = Boolean(prevMember && prevRole !== resolvedRole);

    if (perms.canAssignRoles) {
      if (isTargetSelf && prevMember && prevRole === 'Leader' && resolvedRole !== 'Leader') {
        setEditingMember((cur) => ({ ...cur, role: prevRole }));
        notify(
          isAdmin || isTargetOwner
            ? 'Ủa tự hủy à sếp =)) Owner bất tử không tự giáng chức được đâu, vẫn phải gánh team tiếp nhé!'
            : 'Khoan đã bạn ơi, định "tự hủy" trốn deadline à =)) Leader không tự giáng chức được đâu — muốn xuống chức thì nhắn Owner nha!',
          'error'
        );
        return;
      }

      if (isTargetOwner && resolvedRole !== 'Leader') {
        setEditingMember((cur) => ({ ...cur, role: 'Leader' }));
        notify('Á à định đảo chính lật ghế Owner hả =)) Bất khả xâm phạm nhé bạn ơi!', 'error');
        return;
      }

      const leaderRoleBlocked =
        !isAdmin &&
        (prevMember
          ? roleChanged && (prevRole === 'Leader' || resolvedRole === 'Leader')
          : resolvedRole === 'Leader');
      if (leaderRoleBlocked) {
        setEditingMember((cur) => ({ ...cur, role: prevMember ? prevRole : 'Member' }));
        notify(
          'Bình tĩnh bạn ơi, ghế Leader chỉ có Owner mới phát và thu hồi được thôi nhé =))',
          'error'
        );
        return;
      }
    }

    const saved: Member = {
      ...editingMember,
      id: editingMember.id || uid('m'),
      fullName: editingMember.fullName.trim(),
      email: resolvedEmail,
      role: resolvedRole,
    };

    const oldName = prevMember ? prevMember.fullName.trim() : '';
    const newName = saved.fullName;
    const nameChanged = Boolean(oldName && newName && oldName !== newName);
    const oldNameLower = oldName.toLowerCase();
    const mapName = (val: string) =>
      val && val.trim().toLowerCase() === oldNameLower ? newName : val;

    updateActiveProgram((prev) => {
      const exists = prev.members.some((m) => m.id === saved.id);
      const nextMembers = exists
        ? prev.members.map((m) => (m.id === saved.id ? saved : m))
        : [...prev.members, saved];

      if (!nameChanged) {
        return {
          ...prev,
          members: nextMembers,
        };
      }

      return {
        ...prev,
        members: nextMembers,
        tasks: prev.tasks.map((t) => ({
          ...t,
          pic: mapName(t.pic),
          reviewer: t.reviewer ? mapName(t.reviewer) : t.reviewer,
        })),
        contentPosts: prev.contentPosts.map((c) => ({
          ...c,
          ttPic: mapName(c.ttPic),
          ktPic: mapName(c.ktPic),
        })),
        crossFollow: prev.crossFollow.map((cf) => ({
          ...cf,
          picNames: cf.picNames.map(mapName),
        })),
        onsiteAllocations: prev.onsiteAllocations.map((o) => ({
          ...o,
          memberName: mapName(o.memberName),
        })),
        runOfShow: prev.runOfShow.map((r) => ({
          ...r,
          pic: mapName(r.pic),
        })),
        liveUpdates: prev.liveUpdates.map((lu) => ({
          ...lu,
          pic: mapName(lu.pic),
        })),
      };
    });
    notify(
      !perms.canManageMembers
        ? 'Đã cập nhật hồ sơ của bạn!'
        : editingMember.id
        ? 'Đã cập nhật thông tin thành viên.'
        : 'Đã thêm thành viên mới.'
    );
    setMemberModalOpen(false);

    // Sync self display name back to Supabase ttkt_profiles
    if (
      isTargetSelf &&
      user?.mode === 'supabase' &&
      (!prevMember ||
        prevMember.fullName.trim() !== saved.fullName ||
        (user.name || '').trim() !== saved.fullName)
    ) {
      const client = getSupabaseClient();
      if (client) {
        void client
          .rpc('update_own_profile_name', { p_full_name: saved.fullName })
          .then(() => {
            void reloadCurrentUser();
          });
      }
    }

    // Sync updated member role back to Supabase ttkt_profiles (Leader/Owner only)
    if (user?.mode === 'supabase' && perms.canAssignRoles && saved.email.trim()) {
      const client = getSupabaseClient();
      if (client) {
        void client
          .rpc('sync_member_role_by_email', {
            p_email: saved.email.trim(),
            p_role: saved.role,
          })
          .then(({ error }) => {
            if (error) {
              const msg = /Only Owner can assign or change Leader role/i.test(error.message)
                ? 'Bình tĩnh bạn ơi, ghế Leader chỉ có Owner mới phát và thu hồi được thôi nhé =))'
                : `Chưa đồng bộ được quyền Cloud: ${error.message}`;
              notify(msg, 'error');
            }
          });
      }
    }
  };

  const deleteMember = async (id: string) => {
    const target = members.find((m) => m.id === id);
    if (target && isOwnerEmail(target.email)) {
      notify('Định xóa sổ Owner khỏi team luôn hả =)) Không có cửa đâu nhé!', 'error');
      return;
    }
    if (
      target &&
      user?.email &&
      target.email.trim().toLowerCase() === user.email.trim().toLowerCase()
    ) {
      notify('Bình tĩnh nào, không được tự kích mình khỏi team đâu bạn ơi =))', 'error');
      return;
    }
    if (target && target.role === 'Leader' && !isAdmin) {
      notify('Bình tĩnh bạn ơi, chỉ có Owner mới xóa được Leader nhé =))', 'error');
      return;
    }
    if (target && target.role === 'Vice-Leader' && !perms.isLeader) {
      notify('Chỉ Leader hoặc Owner mới được xóa Vice-Leader khỏi team.', 'error');
      return;
    }

    if (user?.mode === 'supabase' && target?.email?.trim()) {
      const client = getSupabaseClient();
      if (client) {
        const { data: revoked, error } = await client.rpc('revoke_member_access_by_email', {
          p_email: target.email.trim(),
          p_program_id: activeProgram.config.id,
          p_reason: `Bạn đã bị xóa khỏi chương trình ${activeProgram.config.code}.`,
        });
        if (error) {
          notify(`Không thể xóa thành viên: ${error.message}`, 'error');
          return;
        }
        updateActiveProgram((prev) => ({
          ...prev,
          members: prev.members.filter((m) => m.id !== id),
        }));
        notify(
          revoked
            ? 'Đã xóa thành viên & thu hồi ngay quyền truy cập dashboard!'
            : 'Đã xóa thành viên khỏi chương trình này.'
        );
        return;
      }
    }

    updateActiveProgram((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== id),
    }));
    notify('Đã xóa thành viên khỏi danh sách.');
  };

  const openAddCross = () => {
    setEditingCross(emptyCross(config.externalTeams[0] || ''));
    setCrossModalOpen(true);
  };

  const openEditCross = (c: CrossFollowItem) => {
    setEditingCross({ ...c, picNames: [...c.picNames] });
    setCrossModalOpen(true);
  };

  const toggleCrossPic = (fullName: string) => {
    setEditingCross((prev) => ({
      ...prev,
      picNames: prev.picNames.includes(fullName)
        ? prev.picNames.filter((n) => n !== fullName)
        : [...prev.picNames, fullName],
    }));
  };

  const saveCross = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCross.externalTeam.trim()) return;
    const saved: CrossFollowItem = {
      ...editingCross,
      id: editingCross.id || uid('cf'),
    };
    updateActiveProgram((prev) => {
      const exists = prev.crossFollow.some((c) => c.id === saved.id);
      return {
        ...prev,
        crossFollow: exists
          ? prev.crossFollow.map((c) => (c.id === saved.id ? saved : c))
          : [...prev.crossFollow, saved],
      };
    });
    notify('Đã lưu phân công Follow chéo.');
    setCrossModalOpen(false);
  };

  const deleteCross = (id: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      crossFollow: prev.crossFollow.filter((c) => c.id !== id),
    }));
    notify('Đã xóa mục Follow chéo.');
  };

  const roleTone = (r: MemberRole) =>
    r === 'Leader' ? 'brand' : r === 'Vice-Leader' ? 'violet' : r === 'Support' ? 'amber' : 'slate';

  return (
    <div>
      <SectionHeader
        title="Nhân sự & Follow chéo"
        badge={`${members.length} TV`}
        actions={
          subTab === 'members' ? (
            <>
              <button
                type="button"
                onClick={() => exportMembersCsv(members, config.code)}
                className={secondaryBtnCls}
              >
                <Download className="h-4 w-4" /> Xuất CSV
              </button>
              {perms.canContribute && selfMember && (
                <button
                  type="button"
                  onClick={() => openEditMember(selfMember)}
                  className={secondaryBtnCls}
                >
                  <Pencil className="h-4 w-4 brand-text" /> Sửa hồ sơ của tôi
                </button>
              )}
              {(perms.isCore || (perms.canContribute && !selfMember)) && members.length > 0 && (
                <button
                  type="button"
                  onClick={() => openMyBackupModal()}
                  className={secondaryBtnCls}
                >
                  <ShieldPlus className="h-4 w-4 brand-text" /> Liên lạc dự phòng
                </button>
              )}
              {perms.canManageMembers && (
                <>
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className={secondaryBtnCls}
                  >
                    <Upload className="h-4 w-4" /> Nhập CSV
                  </button>
                  <button type="button" onClick={openAddMember} className={primaryBtnCls}>
                    <Plus className="h-4 w-4" />
                    Thêm
                  </button>
                </>
              )}
            </>
          ) : perms.canManageMembers ? (
            <button type="button" onClick={openAddCross} className={primaryBtnCls}>
              <Plus className="h-4 w-4" />
              Thêm ban
            </button>
          ) : null
        }
      />

      {/* Sub-tabs */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setSubTab('members')}
            className={`rounded-lg px-4 py-1.5 text-sm font-bold transition cursor-pointer ${
              subTab === 'members' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Danh sách thành viên
          </button>
          <button
            type="button"
            onClick={() => setSubTab('cross')}
            className={`rounded-lg px-4 py-1.5 text-sm font-bold transition cursor-pointer ${
              subTab === 'cross' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Follow chéo ({crossFollow.length})
          </button>
          {perms.canManageMembers && user?.mode === 'supabase' && (
            <button
              type="button"
              onClick={() => {
                setSubTab('pending');
                void refreshPendingProfiles();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-sm font-bold transition cursor-pointer ${
                subTab === 'pending' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chờ duyệt
              {pendingProfiles.length > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-white">
                  {pendingProfiles.length}
                </span>
              )}
            </button>
          )}
        </div>

        {subTab === 'members' && (
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`rounded-lg p-1.5 cursor-pointer ${
                viewMode === 'cards' ? 'brand-soft-bg brand-text' : 'text-slate-400 hover:text-slate-700'
              }`}
              title="Dạng thẻ"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-lg p-1.5 cursor-pointer ${
                viewMode === 'table' ? 'brand-soft-bg brand-text' : 'text-slate-400 hover:text-slate-700'
              }`}
              title="Dạng bảng"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {subTab === 'members' ? (
        <>
          {perms.canManageMembers && user?.mode === 'supabase' && pendingProfiles.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs">
              <div className="flex items-center gap-2.5 text-rose-900">
                <Clock className="h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  Có <strong>{pendingProfiles.length} thành viên mới</strong> đăng ký đang chờ duyệt vào team.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('pending')}
                className="rounded-xl bg-rose-600 px-3 py-1.5 font-bold text-white transition hover:bg-rose-700 cursor-pointer"
              >
                Xem &amp; Duyệt ngay
              </button>
            </div>
          )}
          {/* Filters */}
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm theo tên, biệt danh, lớp, MSSV..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputCls} pl-9`}
              />
            </div>
            <select
              className={inputCls}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="ALL">Tất cả vai trò</option>
              <option value="Leader">Leader</option>
              <option value="Vice-Leader">Vice-Leader</option>
              <option value="Member">Member</option>
              <option value="Support">Support</option>
            </select>
          </div>

          {filteredMembers.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="Chưa có thành viên nào khớp"
              description="Thêm thành viên vào team để bắt đầu phân công Task, Content, Lịch bận và Onsite."
              action={
                <button type="button" onClick={openAddMember} className={primaryBtnCls}>
                  <Plus className="h-4 w-4" /> Thêm thành viên
                </button>
              }
            />
          ) : viewMode === 'cards' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredMembers.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="brand-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white">
                          {getInitials(m.fullName)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-slate-900">
                            {m.fullName}
                            {m.nickname && (
                              <span className="ml-1.5 text-xs font-medium text-slate-400">
                                ({m.nickname})
                              </span>
                            )}
                          </h3>
                          <p className="truncate text-xs text-slate-500">
                            {m.classUnit || 'Chưa cập nhật lớp'}
                            {m.studentId ? ` • ${m.studentId}` : ''}
                          </p>
                        </div>
                      </div>
                      {canEditMember(m) && (
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => openEditMember(m)}
                            title={isSelfMember(m) ? 'Chỉnh sửa hồ sơ của bạn' : 'Chỉnh sửa thành viên'}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {perms.canManageMembers && (
                            <button
                              type="button"
                              onClick={() => deleteMember(m.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge tone={roleTone(m.role)}>{m.role}</Badge>
                      {isSelfMember(m) && <Badge tone="emerald">Bạn</Badge>}
                    </div>
                  </div>

                  <div className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
                    {m.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        <span>{m.phone}</span>
                      </div>
                    )}
                    {m.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        <span className="truncate">{m.email}</span>
                      </div>
                    )}
                    {(m.backupPhone || m.backupEmail || m.backupChannel) ? (
                      <div className="mt-2 rounded-xl border border-amber-200/80 bg-amber-50/60 px-2.5 py-2 text-[11px] text-amber-900 space-y-0.5">
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <span>Dự phòng{m.backupChannel ? ` (${m.backupChannel})` : ''}</span>
                          {canEditMember(m) && (
                            <button
                              type="button"
                              onClick={() => openMyBackupModal(m.id)}
                              className="text-[10px] font-bold underline cursor-pointer"
                            >
                              Cập nhật
                            </button>
                          )}
                        </div>
                        {m.backupPhone && <div>SĐT phụ: {m.backupPhone}</div>}
                        {m.backupEmail && <div className="truncate">Mail phụ: {m.backupEmail}</div>}
                        {m.backupNote && <div className="text-amber-700/90 italic">{m.backupNote}</div>}
                      </div>
                    ) : canEditMember(m) ? (
                      <button
                        type="button"
                        onClick={() => openMyBackupModal(m.id)}
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer"
                      >
                        <ShieldPlus className="h-3 w-3" /> + Thêm liên lạc dự phòng
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Họ tên</th>
                    <th className="px-4 py-3">Lớp / MSSV</th>
                    <th className="px-4 py-3">Vai trò</th>
                    <th className="px-4 py-3">Liên hệ</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMembers.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {m.fullName}
                        {m.nickname && (
                          <span className="ml-1 text-xs font-normal text-slate-400">({m.nickname})</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{m.classUnit || '—'}</div>
                        <div className="text-slate-400">{m.studentId}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={roleTone(m.role)}>{m.role}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{m.phone || '—'}</div>
                        <div className="truncate max-w-[180px] text-slate-400">{m.email}</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canEditMember(m) ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditMember(m)}
                              title={isSelfMember(m) ? 'Chỉnh sửa hồ sơ của bạn' : 'Chỉnh sửa thành viên'}
                              className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {perms.canManageMembers && (
                              <button
                                type="button"
                                onClick={() => deleteMember(m.id)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : subTab === 'pending' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">
              {pendingProfiles.length > 0
                ? `${pendingProfiles.length} hồ sơ đang chờ xét duyệt`
                : 'Không có hồ sơ chờ duyệt'}
            </p>
            <button
              type="button"
              onClick={() => void refreshPendingProfiles()}
              className={secondaryBtnCls}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Tải lại
            </button>
          </div>

          {pendingProfiles.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6" />}
              title="Không có yêu cầu chờ duyệt"
              description="Khi thành viên mới đăng ký tài khoản và gửi hồ sơ, yêu cầu sẽ xuất hiện ngay tại đây."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {pendingProfiles.map((pf: CloudMemberProfile) => {
                const ob = pf.onboarding_data || {};
                const chosenProgId =
                  reviewProgMap[pf.id] || pf.requested_program_id || activeProgram.config.id;
                const chosenRole = reviewRoleMap[pf.id] || 'Member';
                const busy = reviewBusyId === pf.id;
                const reqProg = programs.find((p) => p.config.id === pf.requested_program_id);

                return (
                  <div
                    key={pf.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="brand-bg flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white">
                          {getInitials(pf.full_name || pf.email)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-extrabold text-slate-900">
                              {pf.full_name || 'Thành viên mới'}
                              {ob.nickname ? ` (${ob.nickname})` : ''}
                            </h3>
                            <Badge tone="amber">Chờ duyệt</Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">{pf.email}</p>
                        </div>
                      </div>
                      {reqProg && (
                        <Badge tone="violet">
                          Xin vào: [{reqProg.config.code}] {reqProg.config.name}
                        </Badge>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 rounded-xl bg-slate-50 p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <span className="text-slate-400">SĐT</span>
                        <p className="font-semibold text-slate-800">{ob.phone || '—'}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Lớp / Đơn vị</span>
                        <p className="font-semibold text-slate-800">{ob.classUnit || '—'}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">MSSV</span>
                        <p className="font-semibold text-slate-800">{ob.studentId || '—'}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Liên lạc dự phòng</span>
                        <p className="font-semibold text-slate-800">
                          {[ob.backupChannel, ob.backupPhone, ob.backupEmail, ob.backupContactName]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </p>
                      </div>
                      {ob.socialLink && (
                        <div className="sm:col-span-2">
                          <span className="text-slate-400">Mạng xã hội</span>
                          <p>
                            <a
                              href={safeUrl(ob.socialLink)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold brand-text hover:underline"
                            >
                              Mở link <ExternalLink className="h-3 w-3" />
                            </a>
                          </p>
                        </div>
                      )}
                      {ob.note && (
                        <div className="sm:col-span-2 lg:col-span-4">
                          <span className="text-slate-400">Lời nhắn</span>
                          <p className="mt-0.5 text-slate-700">{ob.note}</p>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <div>
                        <label className={labelCls}>Thêm vào chương trình</label>
                        <select
                          className={inputCls}
                          value={chosenProgId}
                          onChange={(e) =>
                            setReviewProgMap((prev) => ({ ...prev, [pf.id]: e.target.value }))
                          }
                        >
                          {programs.map((p) => (
                            <option key={p.config.id} value={p.config.id}>
                              [{p.config.code}] {p.config.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>
                          Cấp vai trò {!perms.canAssignRoles && '(Chỉ Leader)'}
                        </label>
                        <select
                          disabled={!perms.canAssignRoles}
                          className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
                          value={perms.canAssignRoles ? chosenRole : 'Member'}
                          onChange={(e) =>
                            setReviewRoleMap((prev) => ({
                              ...prev,
                              [pf.id]: e.target.value as AuthUser['role'],
                            }))
                          }
                        >
                          <option value="Member">Member</option>
                          <option value="Vice-Leader">Vice-Leader</option>
                          <option value="Viewer">Viewer</option>
                          {isAdmin && <option value="Leader">Leader</option>}
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Lý do (nếu từ chối)</label>
                        <input
                          className={inputCls}
                          placeholder="Tùy chọn..."
                          value={rejectReasonMap[pf.id] || ''}
                          onChange={(e) =>
                            setRejectReasonMap((prev) => ({ ...prev, [pf.id]: e.target.value }))
                          }
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setReviewBusyId(pf.id);
                          void reviewMemberRegistration(
                            pf,
                            'approved',
                            chosenRole,
                            chosenProgId
                          ).finally(() => setReviewBusyId(null));
                        }}
                        className={primaryBtnCls}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {busy ? 'Đang xử lý...' : 'Duyệt & Thêm vào Nhân sự'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setReviewBusyId(pf.id);
                          void reviewMemberRegistration(
                            pf,
                            'rejected',
                            chosenRole,
                            chosenProgId,
                            rejectReasonMap[pf.id]
                          ).finally(() => setReviewBusyId(null));
                        }}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60 cursor-pointer"
                      >
                        <XCircle className="h-4 w-4" />
                        Từ chối
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {crossFollow.length === 0 ? (
            <div className="md:col-span-2">
              <EmptyState
                icon={<UserCheck className="h-6 w-6" />}
                title="Chưa có phân công Follow chéo"
                description="Gắn nhân sự TTKT phụ trách liên lạc và đồng bộ thông tin với từng ban chức năng."
                action={
                  <button type="button" onClick={openAddCross} className={primaryBtnCls}>
                    <Plus className="h-4 w-4" /> Thêm ban phối hợp
                  </button>
                }
              />
            </div>
          ) : (
            crossFollow.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge tone="brand">Ban phối hợp</Badge>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">{c.externalTeam}</h3>
                  </div>
                  {perms.canManageMembers && (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEditCross(c)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCross(c.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
                <div className="text-xs space-y-1.5">
                  <div>
                    <span className="font-semibold text-slate-500">Nhân sự TTKT trực tiếp: </span>
                    <span className="font-bold text-slate-800">
                      {c.picNames.length > 0 ? c.picNames.join(', ') : 'Chưa phân công'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">Core hỗ trợ / giám sát: </span>
                    <span className="text-slate-700">{c.coreSupport || '—'}</span>
                  </div>
                  {c.contactNote && (
                    <p className="rounded-xl bg-slate-50 p-2.5 text-slate-600">{c.contactNote}</p>
                  )}
                  {c.groupLink && (
                    <a
                      href={safeUrl(c.groupLink)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold brand-text hover:underline"
                    >
                      Mở nhóm phối hợp <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Member Modal */}
      <Modal
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        title={
          !perms.canManageMembers
            ? 'Chỉnh sửa hồ sơ của tôi'
            : editingMember.id
            ? 'Chỉnh sửa thành viên'
            : 'Thêm thành viên mới'
        }
        size="lg"
      >
        <form onSubmit={saveMember} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Họ và tên *</label>
              <input
                required
                className={inputCls}
                value={editingMember.fullName}
                onChange={(e) => setEditingMember({ ...editingMember, fullName: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Tên gọi / Nickname</label>
              <input
                className={inputCls}
                value={editingMember.nickname}
                onChange={(e) => setEditingMember({ ...editingMember, nickname: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>
                Vai trò {!perms.canAssignRoles && '— Chỉ Leader'}
              </label>
              <select
                disabled={!perms.canAssignRoles}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
                value={editingMember.role}
                onChange={(e) =>
                  setEditingMember({ ...editingMember, role: e.target.value as MemberRole })
                }
              >
                <option value="Leader">Leader</option>
                <option value="Vice-Leader">Vice-Leader</option>
                <option value="Member">Member</option>
                <option value="Support">Support</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Lớp / Đơn vị</label>
              <input
                className={inputCls}
                value={editingMember.classUnit}
                onChange={(e) => setEditingMember({ ...editingMember, classUnit: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>MSSV / Mã nội bộ</label>
              <input
                className={inputCls}
                value={editingMember.studentId}
                onChange={(e) => setEditingMember({ ...editingMember, studentId: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Số điện thoại</label>
              <input
                className={inputCls}
                value={editingMember.phone}
                onChange={(e) => setEditingMember({ ...editingMember, phone: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>
                Email {!perms.canManageMembers && '— Cố định theo tài khoản'}
              </label>
              <input
                type="email"
                disabled={!perms.canManageMembers}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
                value={editingMember.email}
                onChange={(e) => setEditingMember({ ...editingMember, email: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Ngày sinh</label>
              <input
                type="date"
                className={inputCls}
                value={editingMember.dob}
                onChange={(e) => setEditingMember({ ...editingMember, dob: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Link Facebook / Portfolio</label>
              <input
                className={inputCls}
                placeholder="https://..."
                value={editingMember.socialLink}
                onChange={(e) => setEditingMember({ ...editingMember, socialLink: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
            <p className="text-xs font-extrabold uppercase text-amber-800">
              Liên lạc dự phòng của bạn
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className={labelCls}>SĐT phụ</label>
                <input
                  className={inputCls}
                  value={editingMember.backupPhone || ''}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, backupPhone: e.target.value })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>Email phụ</label>
                <input
                  type="email"
                  className={inputCls}
                  value={editingMember.backupEmail || ''}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, backupEmail: e.target.value })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>Kênh phụ</label>
                <input
                  className={inputCls}
                  placeholder="Zalo / Telegram / IG"
                  value={editingMember.backupChannel || ''}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, backupChannel: e.target.value })
                  }
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Ghi chú</label>
              <input
                className={inputCls}
                value={editingMember.backupNote || ''}
                onChange={(e) =>
                  setEditingMember({ ...editingMember, backupNote: e.target.value })
                }
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setMemberModalOpen(false)}>
              Hủy
            </button>
            <button type="submit" className={primaryBtnCls}>
              {!perms.canManageMembers ? 'Lưu hồ sơ' : 'Lưu thành viên'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Cross-Follow Modal */}
      <Modal
        open={crossModalOpen}
        onClose={() => setCrossModalOpen(false)}
        title={editingCross.id ? 'Chỉnh sửa Follow chéo' : 'Thêm ban Follow chéo'}
      >
        <form onSubmit={saveCross} className="space-y-4">
          <div>
            <label className={labelCls}>Tên ban phối hợp *</label>
            <input
              required
              className={inputCls}
              value={editingCross.externalTeam}
              onChange={(e) => setEditingCross({ ...editingCross, externalTeam: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Chọn nhân sự TTKT phụ trách trực tiếp</label>
            <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {members.length === 0 ? (
                <span className="text-xs text-slate-400">Hãy thêm thành viên trước.</span>
              ) : (
                members.map((m) => {
                  const selected = editingCross.picNames.includes(m.fullName);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleCrossPic(m.fullName)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                        selected
                          ? 'brand-bg border-transparent text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {m.fullName}
                    </button>
                  );
                })
              )}
            </div>
          </div>
          <div>
            <label className={labelCls}>Core Team hỗ trợ / giám sát</label>
            <input
              className={inputCls}
              placeholder="VD: Leader & Vice-Leader"
              value={editingCross.coreSupport}
              onChange={(e) => setEditingCross({ ...editingCross, coreSupport: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Ghi chú phối hợp</label>
            <textarea
              rows={2}
              className={inputCls}
              value={editingCross.contactNote}
              onChange={(e) => setEditingCross({ ...editingCross, contactNote: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Link group làm việc (nếu có)</label>
            <input
              className={inputCls}
              placeholder="https://..."
              value={editingCross.groupLink}
              onChange={(e) => setEditingCross({ ...editingCross, groupLink: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setCrossModalOpen(false)}>
              Hủy
            </button>
            <button type="submit" className={primaryBtnCls}>
              Lưu phân công
            </button>
          </div>
        </form>
      </Modal>

      <ImportCsvModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        kind="members"
        programCode={config.code}
        defaultSection={config.taskSections[0] || 'Core Team'}
        existingContentCount={activeProgram.contentPosts.length}
        onConfirmMembers={(items) => {
          updateActiveProgram((prev) => ({ ...prev, members: [...prev.members, ...items] }));
          notify(`Đã nhập thành công ${items.length} thành viên từ CSV!`);
        }}
      />

      {/* Self-service Backup Contact Modal for ALL contributors */}
      <Modal
        open={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        title="Liên lạc dự phòng"
      >
        <form onSubmit={saveMyBackup} className="space-y-4">
          <div>
            <label className={labelCls}>Thành viên *</label>
            <select
              disabled={!perms.isCore}
              className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-600`}
              value={backupMemberId}
              onChange={(e) => handleBackupMemberChange(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({m.role})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className={labelCls}>SĐT phụ</label>
              <input
                className={inputCls}
                placeholder="09xx xxx xxx"
                value={backupForm.backupPhone}
                onChange={(e) =>
                  setBackupForm({ ...backupForm, backupPhone: e.target.value })
                }
              />
            </div>
            <div>
              <label className={labelCls}>Email phụ</label>
              <input
                type="email"
                className={inputCls}
                placeholder="backup@gmail.com"
                value={backupForm.backupEmail}
                onChange={(e) =>
                  setBackupForm({ ...backupForm, backupEmail: e.target.value })
                }
              />
            </div>
            <div>
              <label className={labelCls}>Kênh phụ</label>
              <input
                className={inputCls}
                placeholder="Zalo / Telegram / IG"
                value={backupForm.backupChannel}
                onChange={(e) =>
                  setBackupForm({ ...backupForm, backupChannel: e.target.value })
                }
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Ghi chú</label>
            <input
              className={inputCls}
              value={backupForm.backupNote}
              onChange={(e) => setBackupForm({ ...backupForm, backupNote: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              className={secondaryBtnCls}
              onClick={() => setBackupModalOpen(false)}
            >
              Hủy
            </button>
            <button type="submit" className={primaryBtnCls}>
              Lưu
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

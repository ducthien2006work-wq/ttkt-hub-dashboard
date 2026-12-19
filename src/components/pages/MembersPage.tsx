import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CrossFollowItem, Member, MemberRole, MemberTrack } from '../../types/dashboard';
import { getInitials, safeUrl, uid } from '../../lib/utils';
import { getPermissions } from '../../lib/permissions';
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
  const { user, activeProgram, updateActiveProgram, notify } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { members, crossFollow, config } = activeProgram;
  const [importOpen, setImportOpen] = useState(false);

  const [subTab, setSubTab] = useState<'members' | 'cross'>('members');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [trackFilter, setTrackFilter] = useState('ALL');

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member>(emptyMember());
  const [skillsInput, setSkillsInput] = useState('');

  const [crossModalOpen, setCrossModalOpen] = useState(false);
  const [editingCross, setEditingCross] = useState<CrossFollowItem>(emptyCross());

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== 'ALL' && m.role !== roleFilter) return false;
      if (trackFilter !== 'ALL' && m.track !== trackFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.nickname.toLowerCase().includes(q) ||
        m.classUnit.toLowerCase().includes(q) ||
        m.skills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [members, search, roleFilter, trackFilter]);

  const openAddMember = () => {
    setEditingMember(emptyMember());
    setSkillsInput('');
    setMemberModalOpen(true);
  };

  const openEditMember = (m: Member) => {
    setEditingMember({ ...m });
    setSkillsInput(m.skills.join(', '));
    setMemberModalOpen(true);
  };

  const saveMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember.fullName.trim()) return;
    const saved: Member = {
      ...editingMember,
      id: editingMember.id || uid('m'),
      fullName: editingMember.fullName.trim(),
      skills: skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    updateActiveProgram((prev) => {
      const exists = prev.members.some((m) => m.id === saved.id);
      return {
        ...prev,
        members: exists
          ? prev.members.map((m) => (m.id === saved.id ? saved : m))
          : [...prev.members, saved],
      };
    });
    notify(editingMember.id ? 'Đã cập nhật thông tin thành viên.' : 'Đã thêm thành viên mới.');
    setMemberModalOpen(false);
  };

  const deleteMember = (id: string) => {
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
        badge={`${members.length} thành viên`}
        subtitle="Danh bạ thành viên TTKT và phân công nhân sự phụ trách phối hợp các ban khác."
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
                    Thêm thành viên
                  </button>
                </>
              )}
            </>
          ) : perms.canManageMembers ? (
            <button type="button" onClick={openAddCross} className={primaryBtnCls}>
              <Plus className="h-4 w-4" />
              Thêm ban phối hợp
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
          {/* Filters */}
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm theo tên, biệt danh, lớp, kỹ năng..."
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
            <select
              className={inputCls}
              value={trackFilter}
              onChange={(e) => setTrackFilter(e.target.value)}
            >
              <option value="ALL">Tất cả mảng</option>
              <option value="Truyền thông">Truyền thông</option>
              <option value="Kỹ thuật">Kỹ thuật</option>
              <option value="Cả hai">Cả hai</option>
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
                      {perms.canManageMembers && (
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => openEditMember(m)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMember(m.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge tone={roleTone(m.role)}>{m.role}</Badge>
                      <Badge tone={m.track === 'Kỹ thuật' ? 'sky' : m.track === 'Truyền thông' ? 'emerald' : 'slate'}>
                        {m.track}
                      </Badge>
                    </div>

                    {m.skills.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {m.skills.map((s) => (
                          <span
                            key={s}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    )}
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
                    <th className="px-4 py-3">Mảng</th>
                    <th className="px-4 py-3">Liên hệ</th>
                    <th className="px-4 py-3">Kỹ năng</th>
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
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">{m.track}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{m.phone || '—'}</div>
                        <div className="truncate max-w-[180px] text-slate-400">{m.email}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{m.skills.join(', ') || '—'}</td>
                      <td className="px-4 py-3 text-right">
                        {perms.canManageMembers ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditMember(m)}
                              className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMember(m.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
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
        title={editingMember.id ? 'Chỉnh sửa thành viên' : 'Thêm thành viên mới'}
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
              <label className={labelCls}>Vai trò</label>
              <select
                className={inputCls}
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
              <label className={labelCls}>Mảng chuyên môn</label>
              <select
                className={inputCls}
                value={editingMember.track}
                onChange={(e) =>
                  setEditingMember({ ...editingMember, track: e.target.value as MemberTrack })
                }
              >
                <option value="Truyền thông">Truyền thông</option>
                <option value="Kỹ thuật">Kỹ thuật</option>
                <option value="Cả hai">Cả hai</option>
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
              <label className={labelCls}>Email</label>
              <input
                type="email"
                className={inputCls}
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
          <div>
            <label className={labelCls}>Kỹ năng / Thế mạnh (phân cách bằng dấu phẩy)</label>
            <input
              className={inputCls}
              placeholder="VD: Design Key Visual, LED, Quay phim, Copywriting"
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setMemberModalOpen(false)}>
              Hủy
            </button>
            <button type="submit" className={primaryBtnCls}>
              Lưu thành viên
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
    </div>
  );
};

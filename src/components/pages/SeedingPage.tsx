import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  Heart,
  MessageCircle,
  Plus,
  Radio,
  Share2,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getPermissions } from '../../lib/permissions';
import { SeedingPhase, SeedingPostMetric, SeedingTeamRow } from '../../types/dashboard';
import { formatDayMonth, safeUrl, toLocalDateString, uid } from '../../lib/utils';
import {
  Badge,
  EmptyState,
  Modal,
  SectionHeader,
  StatCard,
  inputCls,
  labelCls,
  primaryBtnCls,
  secondaryBtnCls,
} from '../ui/Modal';
import { GroupedBarChart } from '../ui/Charts';

export const SeedingPage: React.FC = () => {
  const { user, activeProgram, updateActiveProgram, notify } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { seedingPhases, seedingPosts } = activeProgram;

  const [subTab, setSubTab] = useState<'phases' | 'posts'>('phases');
  const [activePhaseId, setActivePhaseId] = useState<string>(seedingPhases[0]?.id || '');
  const [postChartMode, setPostChartMode] = useState<'breakdown' | 'total'>('breakdown');

  const [phaseModalOpen, setPhaseModalOpen] = useState(false);
  const [newPhase, setNewPhase] = useState({
    name: `Đợt ${seedingPhases.length + 1}`,
    dateRange: '',
    phaseLabel: 'Pre-Onsite',
    fanpagePerMember: 15,
    tiktokPerMember: 10,
  });

  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [newTeam, setNewTeam] = useState({ teamName: '', memberCount: 8 });

  const [postModalOpen, setPostModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<SeedingPostMetric>({
    id: '',
    postTitle: '',
    airDate: toLocalDateString(),
    postType: 'Bình thường',
    likes: 0,
    comments: 0,
    shares: 0,
    targetLikes: 120,
    targetComments: 30,
    targetShares: 10,
    link: '',
    note: '',
  });

  const activePhase = useMemo(
    () => seedingPhases.find((p) => p.id === activePhaseId) || seedingPhases[0] || null,
    [seedingPhases, activePhaseId]
  );

  const phaseTotals = useMemo(() => {
    if (!activePhase) return { members: 0, fbKpi: 0, fbActual: 0, ttKpi: 0, ttActual: 0 };
    const members = activePhase.teams.reduce((s, t) => s + t.memberCount, 0);
    const fbKpi = members * activePhase.fanpagePerMember;
    const ttKpi = members * activePhase.tiktokPerMember;
    const fbActual = activePhase.teams.reduce((s, t) => s + t.fanpageActual, 0);
    const ttActual = activePhase.teams.reduce((s, t) => s + t.tiktokActual, 0);
    return { members, fbKpi, fbActual, ttKpi, ttActual };
  }, [activePhase]);

  const addPhase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhase.name.trim()) return;
    const created: SeedingPhase = {
      id: uid('sp'),
      ...newPhase,
      teams: activeProgram.config.externalTeams.map((t) => ({
        id: uid('st'),
        teamName: t,
        memberCount: 8,
        fanpageActual: 0,
        tiktokActual: 0,
      })),
    };
    updateActiveProgram((prev) => ({
      ...prev,
      seedingPhases: [...prev.seedingPhases, created],
    }));
    setActivePhaseId(created.id);
    setPhaseModalOpen(false);
    notify('Đã tạo đợt Seeding mới.');
  };

  const addTeamRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePhase || !newTeam.teamName.trim()) return;
    const row: SeedingTeamRow = {
      id: uid('st'),
      teamName: newTeam.teamName.trim(),
      memberCount: Number(newTeam.memberCount) || 1,
      fanpageActual: 0,
      tiktokActual: 0,
    };
    updateActiveProgram((prev) => ({
      ...prev,
      seedingPhases: prev.seedingPhases.map((p) =>
        p.id === activePhase.id ? { ...p, teams: [...p.teams, row] } : p
      ),
    }));
    setNewTeam({ teamName: '', memberCount: 8 });
    setTeamModalOpen(false);
    notify('Đã thêm team vào đợt Seeding.');
  };

  const updateTeamValue = (
    teamId: string,
    field: 'memberCount' | 'fanpageActual' | 'tiktokActual',
    value: number
  ) => {
    if (!activePhase) return;
    updateActiveProgram((prev) => ({
      ...prev,
      seedingPhases: prev.seedingPhases.map((p) =>
        p.id === activePhase.id
          ? {
              ...p,
              teams: p.teams.map((t) =>
                t.id === teamId ? { ...t, [field]: Math.max(0, value) } : t
              ),
            }
          : p
      ),
    }));
  };

  const deleteTeamRow = (teamId: string) => {
    if (!activePhase) return;
    updateActiveProgram((prev) => ({
      ...prev,
      seedingPhases: prev.seedingPhases.map((p) =>
        p.id === activePhase.id ? { ...p, teams: p.teams.filter((t) => t.id !== teamId) } : p
      ),
    }));
  };

  const savePostMetric = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost.postTitle.trim()) return;
    const saved: SeedingPostMetric = {
      ...editingPost,
      id: editingPost.id || uid('spost'),
    };
    updateActiveProgram((prev) => {
      const exists = prev.seedingPosts.some((p) => p.id === saved.id);
      return {
        ...prev,
        seedingPosts: exists
          ? prev.seedingPosts.map((p) => (p.id === saved.id ? saved : p))
          : [saved, ...prev.seedingPosts],
      };
    });
    setPostModalOpen(false);
    notify('Đã lưu chỉ số tương tác bài đăng.');
  };

  const deletePostMetric = (id: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      seedingPosts: prev.seedingPosts.filter((p) => p.id !== id),
    }));
  };

  const pct = (actual: number, kpi: number) =>
    kpi > 0 ? Math.min(100, Math.round((actual / kpi) * 100)) : 0;

  return (
    <div>
      <SectionHeader
        title="Seeding & KPI"
        actions={
          subTab === 'phases' ? (
            perms.isCore ? (
              <button
                type="button"
                onClick={() => setPhaseModalOpen(true)}
                className={primaryBtnCls}
              >
                <Plus className="h-4 w-4" />
                Thêm đợt
              </button>
            ) : null
          ) : perms.canContribute ? (
            <button
              type="button"
              onClick={() => {
                setEditingPost({
                  id: '',
                  postTitle: '',
                  airDate: toLocalDateString(),
                  postType: 'Bình thường',
                  likes: 0,
                  comments: 0,
                  shares: 0,
                  targetLikes: 120,
                  targetComments: 30,
                  targetShares: 10,
                  link: '',
                  note: '',
                });
                setPostModalOpen(true);
              }}
              className={primaryBtnCls}
            >
              <Plus className="h-4 w-4" />
              Thêm bài
            </button>
          ) : null
        }
      />

      <div className="mb-5 inline-flex rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setSubTab('phases')}
          className={`rounded-lg px-4 py-1.5 text-sm font-bold cursor-pointer ${
            subTab === 'phases' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Follow Fanpage & TikTok
        </button>
        <button
          type="button"
          onClick={() => setSubTab('posts')}
          className={`rounded-lg px-4 py-1.5 text-sm font-bold cursor-pointer ${
            subTab === 'posts' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Seeding Post ({seedingPosts.length})
        </button>
      </div>

      {subTab === 'phases' ? (
        !activePhase ? (
          <EmptyState
            icon={<Radio className="h-6 w-6" />}
            title="Chưa có đợt Seeding nào"
            description="Tạo đợt Seeding (Pre-Onsite / Post-Onsite) để tự động tính KPI cho từng ban."
            action={
              <button type="button" onClick={() => setPhaseModalOpen(true)} className={primaryBtnCls}>
                <Plus className="h-4 w-4" /> Tạo đợt Seeding
              </button>
            }
          />
        ) : (
          <div className="space-y-5">
            {/* Phase selector */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {seedingPhases.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActivePhaseId(p.id)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                      activePhase.id === p.id
                        ? 'brand-bg border-transparent text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {p.name} · {p.phaseLabel}
                  </button>
                ))}
              </div>
              {perms.isCore && (
                <button
                  type="button"
                  onClick={() => setTeamModalOpen(true)}
                  className={secondaryBtnCls}
                >
                  <Plus className="h-4 w-4" />
                  Thêm ban
                </button>
              )}
            </div>

            {/* Phase KPI cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Tổng nhân sự BTC"
                value={phaseTotals.members}
                hint={`${activePhase.dateRange || 'Linh hoạt'}`}
                icon={<TrendingUp className="h-5 w-5" />}
                tone="slate"
              />
              <StatCard
                label="Định mức / người"
                value={`${activePhase.fanpagePerMember} FB · ${activePhase.tiktokPerMember} TT`}
                hint="Định mức mỗi thành viên"
                icon={<Radio className="h-5 w-5" />}
                tone="brand"
              />
              <StatCard
                label="Fanpage Follow"
                value={`${phaseTotals.fbActual}/${phaseTotals.fbKpi}`}
                hint={`Đạt ${pct(phaseTotals.fbActual, phaseTotals.fbKpi)}% KPI đợt`}
                icon={<Heart className="h-5 w-5" />}
                tone="sky"
              />
              <StatCard
                label="TikTok Follow"
                value={`${phaseTotals.ttActual}/${phaseTotals.ttKpi}`}
                hint={`Đạt ${pct(phaseTotals.ttActual, phaseTotals.ttKpi)}% KPI đợt`}
                icon={<Share2 className="h-5 w-5" />}
                tone="emerald"
              />
            </div>

            {activePhase.teams.length > 0 && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">Fanpage Follow: Thực tế vs KPI</h3>
                  <GroupedBarChart
                    height={210}
                    items={activePhase.teams.map((t) => ({
                      label: t.teamName,
                      values: [
                        { series: 'Thực tế', value: t.fanpageActual, color: '#0EA5E9' },
                        { series: 'KPI', value: t.memberCount * activePhase.fanpagePerMember, color: '#CBD5E1' },
                      ],
                    }))}
                  />
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">TikTok Follow: Thực tế vs KPI</h3>
                  <GroupedBarChart
                    height={210}
                    items={activePhase.teams.map((t) => ({
                      label: t.teamName,
                      values: [
                        { series: 'Thực tế', value: t.tiktokActual, color: '#10B981' },
                        { series: 'KPI', value: t.memberCount * activePhase.tiktokPerMember, color: '#CBD5E1' },
                      ],
                    }))}
                  />
                </div>
              </div>
            )}

            {/* Team Tracking Table */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Ban / Team</th>
                    <th className="px-4 py-3 text-center">Số TV</th>
                    <th className="px-4 py-3 text-center">KPI Fanpage</th>
                    <th className="px-4 py-3 text-center">Thực đạt FB</th>
                    <th className="px-4 py-3">Tiến độ FB</th>
                    <th className="px-4 py-3 text-center">KPI TikTok</th>
                    <th className="px-4 py-3 text-center">Thực đạt TT</th>
                    <th className="px-4 py-3 text-right">Xóa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activePhase.teams.map((t) => {
                    const fbKpi = t.memberCount * activePhase.fanpagePerMember;
                    const ttKpi = t.memberCount * activePhase.tiktokPerMember;
                    const fbRate = pct(t.fanpageActual, fbKpi);
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">{t.teamName}</td>
                        <td className="px-4 py-3 text-center">
                          <input
                            disabled={!perms.isCore}
                            type="number"
                            min={0}
                            className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center text-xs font-bold disabled:bg-slate-50 disabled:text-slate-400"
                            value={t.memberCount}
                            onChange={(e) =>
                              updateTeamValue(t.id, 'memberCount', Number(e.target.value))
                            }
                          />
                        </td>
                        <td className="px-4 py-3 text-center text-xs font-bold text-slate-500">
                          {fbKpi}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <input
                            disabled={!perms.canContribute}
                            type="number"
                            min={0}
                            className="w-20 rounded-lg border border-sky-200 bg-sky-50/50 px-2 py-1 text-center text-xs font-bold text-sky-800 disabled:opacity-60"
                            value={t.fanpageActual}
                            onChange={(e) =>
                              updateTeamValue(t.id, 'fanpageActual', Number(e.target.value))
                            }
                          />
                        </td>
                        <td className="px-4 py-3 min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="brand-bg h-full transition-all"
                                style={{ width: `${fbRate}%` }}
                              />
                            </div>
                            <span className="w-9 text-right text-xs font-bold text-slate-600">
                              {fbRate}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center text-xs font-bold text-slate-500">
                          {ttKpi}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <input
                            disabled={!perms.canContribute}
                            type="number"
                            min={0}
                            className="w-20 rounded-lg border border-emerald-200 bg-emerald-50/50 px-2 py-1 text-center text-xs font-bold text-emerald-800 disabled:opacity-60"
                            value={t.tiktokActual}
                            onChange={(e) =>
                              updateTeamValue(t.id, 'tiktokActual', Number(e.target.value))
                            }
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          {perms.canDeleteRecords && (
                            <button
                              type="button"
                              onClick={() => deleteTeamRow(t.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-5">
          {seedingPosts.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">Biểu đồ tương tác bài đăng</h3>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setPostChartMode('breakdown')}
                    className={`rounded-md px-2.5 py-1 cursor-pointer ${
                      postChartMode === 'breakdown' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Like / Cmt / Share
                  </button>
                  <button
                    type="button"
                    onClick={() => setPostChartMode('total')}
                    className={`rounded-md px-2.5 py-1 cursor-pointer ${
                      postChartMode === 'total' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Tổng vs KPI
                  </button>
                </div>
              </div>
              <GroupedBarChart
                height={230}
                items={seedingPosts.slice(0, 8).map((sp) => ({
                  label: sp.postTitle,
                  values:
                    postChartMode === 'breakdown'
                      ? [
                          { series: 'Like', value: sp.likes, color: '#F43F5E' },
                          { series: 'Comment', value: sp.comments, color: '#0EA5E9' },
                          { series: 'Share', value: sp.shares, color: '#10B981' },
                        ]
                      : [
                          {
                            series: 'Tổng tương tác',
                            value: sp.likes + sp.comments + sp.shares,
                            color: '#6366F1',
                          },
                          {
                            series: 'KPI mục tiêu',
                            value: sp.targetLikes + sp.targetComments + sp.targetShares,
                            color: '#CBD5E1',
                          },
                        ],
                }))}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {seedingPosts.length === 0 ? (
            <div className="md:col-span-2">
              <EmptyState
                icon={<TrendingUp className="h-6 w-6" />}
                title="Chưa có báo cáo bài đăng"
                description="Lưu lại chỉ số Like, Comment, Share của từng bài sau khi On-Air."
              />
            </div>
          ) : (
            seedingPosts.map((sp) => (
              <div
                key={sp.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone={sp.postType === 'Quan trọng' ? 'brand' : 'slate'}>
                        {sp.postType}
                      </Badge>
                      <span className="text-xs text-slate-500">{formatDayMonth(sp.airDate)}</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">{sp.postTitle}</h3>
                  </div>
                  <div className="flex gap-1">
                    {perms.canContribute && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPost(sp);
                          setPostModalOpen(true);
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Sửa
                      </button>
                    )}
                    {perms.canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => deletePostMetric(sp.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Like', icon: Heart, val: sp.likes, target: sp.targetLikes, cls: 'text-rose-600 bg-rose-50' },
                    { label: 'Comment', icon: MessageCircle, val: sp.comments, target: sp.targetComments, cls: 'text-sky-600 bg-sky-50' },
                    { label: 'Share', icon: Share2, val: sp.shares, target: sp.targetShares, cls: 'text-emerald-600 bg-emerald-50' },
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <div key={m.label} className={`rounded-xl p-2.5 ${m.cls}`}>
                        <div className="flex items-center gap-1 text-[11px] font-bold">
                          <Icon className="h-3.5 w-3.5" /> {m.label}
                        </div>
                        <p className="mt-1 text-lg font-extrabold text-slate-900">
                          {m.val}
                          <span className="text-xs font-medium text-slate-500">/{m.target}</span>
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{sp.note || 'Chưa có ghi chú'}</span>
                  {sp.link && (
                    <a
                      href={safeUrl(sp.link)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-bold brand-text hover:underline"
                    >
                      Xem bài <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))
          )}
          </div>
        </div>
      )}

      {/* Add Phase Modal */}
      <Modal
        open={phaseModalOpen}
        onClose={() => setPhaseModalOpen(false)}
        title="Tạo đợt Seeding mới"
      >
        <form onSubmit={addPhase} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Tên đợt *</label>
              <input
                required
                className={inputCls}
                value={newPhase.name}
                onChange={(e) => setNewPhase({ ...newPhase, name: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Giai đoạn (Phase)</label>
              <input
                className={inputCls}
                value={newPhase.phaseLabel}
                onChange={(e) => setNewPhase({ ...newPhase, phaseLabel: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Khoảng thời gian</label>
            <input
              className={inputCls}
              placeholder="VD: 01/10 – 07/10/2026"
              value={newPhase.dateRange}
              onChange={(e) => setNewPhase({ ...newPhase, dateRange: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>KPI Fanpage / người</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={newPhase.fanpagePerMember}
                onChange={(e) =>
                  setNewPhase({ ...newPhase, fanpagePerMember: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className={labelCls}>KPI TikTok / người</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={newPhase.tiktokPerMember}
                onChange={(e) =>
                  setNewPhase({ ...newPhase, tiktokPerMember: Number(e.target.value) })
                }
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setPhaseModalOpen(false)}>
              Hủy
            </button>
            <button type="submit" className={primaryBtnCls}>Tạo đợt</button>
          </div>
        </form>
      </Modal>

      {/* Add Team Row Modal */}
      <Modal
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        title="Thêm ban vào đợt Seeding"
        size="sm"
      >
        <form onSubmit={addTeamRow} className="space-y-4">
          <div>
            <label className={labelCls}>Tên ban / team *</label>
            <input
              required
              className={inputCls}
              value={newTeam.teamName}
              onChange={(e) => setNewTeam({ ...newTeam, teamName: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Số lượng thành viên</label>
            <input
              type="number"
              min={1}
              className={inputCls}
              value={newTeam.memberCount}
              onChange={(e) => setNewTeam({ ...newTeam, memberCount: Number(e.target.value) })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setTeamModalOpen(false)}>
              Hủy
            </button>
            <button type="submit" className={primaryBtnCls}>Thêm</button>
          </div>
        </form>
      </Modal>

      {/* Post Metric Modal */}
      <Modal
        open={postModalOpen}
        onClose={() => setPostModalOpen(false)}
        title={editingPost.id ? 'Cập nhật hiệu quả bài đăng' : 'Thêm báo cáo bài đăng'}
      >
        <form onSubmit={savePostMetric} className="space-y-4">
          <div>
            <label className={labelCls}>Tên bài đăng *</label>
            <input
              required
              className={inputCls}
              value={editingPost.postTitle}
              onChange={(e) => setEditingPost({ ...editingPost, postTitle: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Ngày đăng</label>
              <input
                type="date"
                className={inputCls}
                value={editingPost.airDate}
                onChange={(e) => setEditingPost({ ...editingPost, airDate: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Loại bài</label>
              <select
                className={inputCls}
                value={editingPost.postType}
                onChange={(e) =>
                  setEditingPost({
                    ...editingPost,
                    postType: e.target.value as 'Bình thường' | 'Quan trọng',
                  })
                }
              >
                <option value="Bình thường">Bình thường</option>
                <option value="Quan trọng">Quan trọng</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Likes (Thực)</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={editingPost.likes}
                onChange={(e) => setEditingPost({ ...editingPost, likes: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className={labelCls}>Comments (Thực)</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={editingPost.comments}
                onChange={(e) =>
                  setEditingPost({ ...editingPost, comments: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className={labelCls}>Shares (Thực)</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={editingPost.shares}
                onChange={(e) => setEditingPost({ ...editingPost, shares: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className={labelCls}>Target Likes</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={editingPost.targetLikes}
                onChange={(e) =>
                  setEditingPost({ ...editingPost, targetLikes: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className={labelCls}>Target Cmt</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={editingPost.targetComments}
                onChange={(e) =>
                  setEditingPost({ ...editingPost, targetComments: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className={labelCls}>Target Share</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={editingPost.targetShares}
                onChange={(e) =>
                  setEditingPost({ ...editingPost, targetShares: Number(e.target.value) })
                }
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Link bài viết</label>
            <input
              className={inputCls}
              placeholder="https://..."
              value={editingPost.link}
              onChange={(e) => setEditingPost({ ...editingPost, link: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Ghi chú</label>
            <input
              className={inputCls}
              value={editingPost.note}
              onChange={(e) => setEditingPost({ ...editingPost, note: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryBtnCls} onClick={() => setPostModalOpen(false)}>
              Hủy
            </button>
            <button type="submit" className={primaryBtnCls}>Lưu báo cáo</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

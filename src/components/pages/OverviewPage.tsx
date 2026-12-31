import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  Copy,
  FileCheck2,
  FolderOpen,
  Megaphone,
  Palette,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModuleKey } from '../../types/dashboard';
import { SCHEDULE_DAY_LABELS, formatDayMonth, formatVND, getDeadlineMeta, safeUrl } from '../../lib/utils';
import { getNextMeetingOccurrence } from '../../lib/meetings';
import { isAllMembersPic, parsePicNames } from '../../lib/notifications';
import { buildStandardFileName } from '../../lib/googleCalendar';
import { getPermissions } from '../../lib/permissions';
import { Badge, StatCard } from '../ui/Modal';
import { DonutChart, TrendAreaChart } from '../ui/Charts';

export const OverviewPage: React.FC<{ onNavigate: (tab: ModuleKey) => void }> = ({
  onNavigate,
}) => {
  const { user, activeProgram, notify, updateActiveProgram } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { config, members, tasks, contentPosts, expenses } = activeProgram;
  const [secondaryDonutMode, setSecondaryDonutMode] = useState<'content' | 'budget'>('content');

  const stats = useMemo(() => {
    const doneTasks = tasks.filter((t) => t.status === 'Done').length;
    const overdueTasks = tasks.filter(
      (t) => t.status !== 'Done' && getDeadlineMeta(t.deadlineFinal, false).tone === 'late'
    ).length;
    const waitingFeedback = tasks.filter(
      (t) => t.status === 'Chờ duyệt' || t.feedbackStatus === 'Cần sửa'
    ).length;

    const activePosts = contentPosts.filter((p) => !p.isCanceled);
    const onAirPosts = activePosts.filter((p) => p.isOnAir).length;
    const waitingApproval = activePosts.filter(
      (p) => !p.isOnAir && (!p.approvedToPost || !p.submittedToLead)
    );

    const spent = expenses.reduce((sum, e) => sum + e.quantity * e.unitPrice, 0);
    const pendingRefund = expenses
      .filter((e) => e.status === 'Chưa giải ngân')
      .reduce((sum, e) => sum + e.quantity * e.unitPrice, 0);

    return {
      doneTasks,
      overdueTasks,
      waitingFeedback,
      activePostsCount: activePosts.length,
      onAirPosts,
      waitingApproval,
      spent,
      pendingRefund,
    };
  }, [tasks, contentPosts, expenses]);

  // Combined Deadline Radar (Tasks + Content TT/KT deadlines)
  const radarItems = useMemo(() => {
    const list: {
      id: string;
      kind: 'Task' | 'Caption (TT)' | 'Ấn phẩm (KT)';
      title: string;
      pic: string;
      deadline: string;
      meta: ReturnType<typeof getDeadlineMeta>;
      target: ModuleKey;
    }[] = [];

    tasks.forEach((t) => {
      if (t.status === 'Done') return;
      list.push({
        id: `t-${t.id}`,
        kind: 'Task',
        title: t.name,
        pic: t.pic || 'Chưa phân công',
        deadline: t.deadlineFinal,
        meta: getDeadlineMeta(t.deadlineFinal, false),
        target: 'tasks',
      });
    });

    contentPosts.forEach((p) => {
      if (p.isCanceled || p.isOnAir) return;
      if (p.ttStatus !== 'Done' && p.ttDeadline) {
        list.push({
          id: `tt-${p.id}`,
          kind: 'Caption (TT)',
          title: `${p.code}: ${p.title}`,
          pic: p.ttPic || 'Chưa gắn PIC',
          deadline: p.ttDeadline,
          meta: getDeadlineMeta(p.ttDeadline, false),
          target: 'content',
        });
      }
      if (p.ktStatus !== 'Done' && p.ktDeadline) {
        list.push({
          id: `kt-${p.id}`,
          kind: 'Ấn phẩm (KT)',
          title: `${p.code}: ${p.title}`,
          pic: p.ktPic || 'Chưa gắn PIC',
          deadline: p.ktDeadline,
          meta: getDeadlineMeta(p.ktDeadline, false),
          target: 'content',
        });
      }
    });

    return list
      .sort((a, b) => (a.meta.daysDiff ?? 999) - (b.meta.daysDiff ?? 999))
      .slice(0, 7);
  }, [tasks, contentPosts]);

  // Workload by member
  const workload = useMemo(() => {
    const map = new Map<string, { name: string; active: number; done: number }>();
    members.forEach((m) => map.set(m.fullName, { name: m.fullName, active: 0, done: 0 }));

    tasks.forEach((t) => {
      if (!t.pic || isAllMembersPic(t.pic)) return;
      for (const picName of parsePicNames(t.pic)) {
        const entry = map.get(picName) || { name: picName, active: 0, done: 0 };
        if (t.status === 'Done') entry.done += 1;
        else entry.active += 1;
        map.set(picName, entry);
      }
    });

    return [...map.values()]
      .sort((a, b) => b.active - a.active || b.done - a.done)
      .slice(0, 8);
  }, [members, tasks]);

  const maxWorkload = Math.max(1, ...workload.map((w) => w.active + w.done));

  // Chart datasets
  const taskStatusSegments = useMemo(
    () => [
      { label: 'Nhận task', value: tasks.filter((t) => t.status === 'Nhận task').length, color: '#94A3B8' },
      { label: 'Đang làm', value: tasks.filter((t) => t.status === 'Đang làm').length, color: '#3B82F6' },
      { label: 'Chờ duyệt', value: tasks.filter((t) => t.status === 'Chờ duyệt').length, color: '#F59E0B' },
      { label: 'Đã sửa', value: tasks.filter((t) => t.status === 'Đã sửa theo feedback').length, color: '#8B5CF6' },
      { label: 'Done', value: tasks.filter((t) => t.status === 'Done').length, color: '#10B981' },
    ],
    [tasks]
  );

  const taskDonePct = tasks.length > 0 ? Math.round((stats.doneTasks / tasks.length) * 100) : 0;

  const contentSegments = useMemo(() => {
    const active = contentPosts.filter((p) => !p.isCanceled);
    const onAir = active.filter((p) => p.isOnAir).length;
    const approved = active.filter((p) => !p.isOnAir && p.approvedToPost).length;
    const submitted = active.filter((p) => !p.isOnAir && !p.approvedToPost && p.submittedToLead).length;
    const draft = Math.max(0, active.length - onAir - approved - submitted);
    return [
      { label: 'On-Air', value: onAir, color: '#10B981' },
      { label: 'Đã duyệt đăng', value: approved, color: '#0EA5E9' },
      { label: 'Chờ duyệt', value: submitted, color: '#F59E0B' },
      { label: 'Đang sản xuất', value: draft, color: '#6366F1' },
    ];
  }, [contentPosts]);

  const onAirPct =
    stats.activePostsCount > 0 ? Math.round((stats.onAirPosts / stats.activePostsCount) * 100) : 0;

  const budgetSegments = useMemo(() => {
    const paid = expenses
      .filter((e) => e.status === 'Đã giải ngân')
      .reduce((s, e) => s + e.quantity * e.unitPrice, 0);
    const pending = stats.pendingRefund;
    const spent = paid + pending;
    if (config.budget > 0 && spent > config.budget) {
      return [
        { label: 'Đã giải ngân', value: paid, color: '#10B981' },
        { label: 'Chờ giải ngân', value: pending, color: '#F59E0B' },
        { label: 'Vượt dự toán', value: spent - config.budget, color: '#F43F5E' },
      ];
    }
    return [
      { label: 'Đã giải ngân', value: paid, color: '#10B981' },
      { label: 'Chờ giải ngân', value: pending, color: '#F59E0B' },
      { label: 'Còn lại', value: Math.max(0, config.budget - spent), color: '#E2E8F0' },
    ];
  }, [config.budget, expenses, stats.pendingRefund]);

  const budgetPct = config.budget > 0 ? Math.min(999, Math.round((stats.spent / config.budget) * 100)) : 0;

  const timelinePoints = useMemo(() => {
    const map = new Map<string, { task: number; content: number }>();
    tasks.forEach((t) => {
      if (!t.deadlineFinal) return;
      const entry = map.get(t.deadlineFinal) || { task: 0, content: 0 };
      entry.task += 1;
      map.set(t.deadlineFinal, entry);
    });
    contentPosts.forEach((p) => {
      if (p.isCanceled || !p.onAirDate) return;
      const entry = map.get(p.onAirDate) || { task: 0, content: 0 };
      entry.content += 1;
      map.set(p.onAirDate, entry);
    });
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, 10)
      .map(([dateStr, v]) => ({
        label: formatDayMonth(dateStr),
        value: v.task,
        secondary: v.content,
      }));
  }, [tasks, contentPosts]);

  const overviewSwatches = useMemo(() => {
    if (config.brandPalette && config.brandPalette.length > 0) {
      return config.brandPalette.slice(0, 4);
    }
    return [
      { id: 'p', label: 'Chính', hex: config.primaryColor },
      { id: 'a', label: 'Phụ', hex: config.accentColor },
    ];
  }, [config.accentColor, config.brandPalette, config.primaryColor]);

  const approvePost = (postId: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      contentPosts: prev.contentPosts.map((p) =>
        p.id === postId ? { ...p, submittedToLead: true, approvedToPost: true } : p
      ),
    }));
    notify('Đã duyệt đăng bài thành công!');
  };

  const eventMeta = config.eventDate ? getDeadlineMeta(config.eventDate, false) : null;

  const nextMeetingInfo = useMemo(() => {
    const active = (activeProgram.weeklyMeetings || []).filter((m) => m.active);
    if (active.length === 0) return null;
    const mapped = active.map((m) => ({ m, occ: getNextMeetingOccurrence(m) }));
    mapped.sort((a, b) => a.occ.hoursUntil - b.occ.hoursUntil);
    return mapped[0];
  }, [activeProgram.weeklyMeetings]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="brand-gradient relative overflow-hidden rounded-3xl p-6 text-white shadow-md sm:p-7">
        <div className="pointer-events-none absolute -top-12 -right-12 h-48 w-48 rounded-full bg-white/10 blur-xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-black/10 blur-xl" />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold backdrop-blur">
                {config.code}
              </span>
              <span className="text-xs font-medium text-white/85">{config.period}</span>
              {eventMeta && eventMeta.daysDiff !== null && eventMeta.daysDiff >= 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-900">
                  <CalendarDays className="h-3.5 w-3.5" />
                  D-{eventMeta.daysDiff} đến ngày sự kiện
                </span>
              )}
              {nextMeetingInfo && (
                <button
                  type="button"
                  onClick={() => onNavigate('schedule')}
                  className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5 text-xs font-bold text-white backdrop-blur transition hover:bg-white/35 cursor-pointer"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Họp tuần: {SCHEDULE_DAY_LABELS[nextMeetingInfo.m.day]} · {nextMeetingInfo.m.startTime} ({nextMeetingInfo.occ.countdownLabel})
                </button>
              )}
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {config.name}
            </h1>
            <p className="mt-1 text-sm font-medium text-white/90">
              {config.orgName} • {config.tagline}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-900 shadow-xs transition hover:bg-white/90 cursor-pointer"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Task Board
            </button>
            <button
              type="button"
              onClick={() => onNavigate('content')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/20 px-3.5 py-2 text-xs font-bold text-white backdrop-blur transition hover:bg-white/30 cursor-pointer"
            >
              <Megaphone className="h-3.5 w-3.5" />
              Content
            </button>
            {config.driveFolderUrl && (
              <a
                href={safeUrl(config.driveFolderUrl)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/20 px-3.5 py-2 text-xs font-bold text-white backdrop-blur transition hover:bg-white/30"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Google Drive
              </a>
            )}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Tiến độ Task"
          value={`${stats.doneTasks}/${tasks.length}`}
          hint={
            stats.overdueTasks > 0
              ? `${stats.overdueTasks} task đang trễ hạn`
              : `${stats.waitingFeedback} task chờ duyệt / cần sửa`
          }
          icon={<CheckSquare className="h-5 w-5" />}
          tone={stats.overdueTasks > 0 ? 'rose' : 'brand'}
        />
        <StatCard
          label="Bài đăng On-Air"
          value={`${stats.onAirPosts}/${stats.activePostsCount}`}
          hint={`${stats.waitingApproval.length} bài đang chờ trình / duyệt`}
          icon={<Megaphone className="h-5 w-5" />}
          tone="sky"
        />
        <StatCard
          label="Nhân sự Team"
          value={members.length}
          hint={`${activeProgram.crossFollow.length} ban phối hợp follow chéo`}
          icon={<Users className="h-5 w-5" />}
          tone="emerald"
        />
        <StatCard
          label="Thực chi / Ngân sách"
          value={formatVND(stats.spent)}
          hint={
            stats.pendingRefund > 0
              ? `Chờ giải ngân: ${formatVND(stats.pendingRefund)}`
              : `Ngân sách: ${formatVND(config.budget)}`
          }
          icon={<Wallet className="h-5 w-5" />}
          tone="amber"
        />
      </div>

      {/* Analytics Charts Strip */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 brand-text" />
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
            Biểu đồ phân tích
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Phân bổ Task theo trạng thái</h3>
            <DonutChart
              segments={taskStatusSegments}
              centerValue={`${taskDonePct}%`}
              centerLabel="Hoàn thành"
              size={140}
              emptyText="Chưa có task nào"
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {secondaryDonutMode === 'content' ? 'Tiến độ Content' : 'Cơ cấu Ngân sách'}
              </h3>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setSecondaryDonutMode('content')}
                  className={`rounded-md px-2 py-1 cursor-pointer ${
                    secondaryDonutMode === 'content' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  Content
                </button>
                <button
                  type="button"
                  onClick={() => setSecondaryDonutMode('budget')}
                  className={`rounded-md px-2 py-1 cursor-pointer ${
                    secondaryDonutMode === 'budget' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  Ngân sách
                </button>
              </div>
            </div>
            {secondaryDonutMode === 'content' ? (
              <DonutChart
                segments={contentSegments}
                centerValue={`${onAirPct}%`}
                centerLabel="On-Air"
                size={140}
                emptyText="Chưa có bài đăng nào"
              />
            ) : (
              <DonutChart
                segments={budgetSegments}
                centerValue={`${budgetPct}%`}
                centerLabel="Đã dùng"
                size={140}
                emptyText="Chưa có ngân sách / thực chi"
                formatValue={(v) => formatVND(v)}
              />
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Mật độ Deadline &amp; Lịch đăng</h3>
            <TrendAreaChart
              points={timelinePoints}
              primaryLabel="Task"
              secondaryLabel="Content"
              emptyText="Thêm deadline Task hoặc lịch On-Air để xem xu hướng"
            />
          </div>
        </div>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Deadline Radar */}
        <div className="xl:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4.5 w-4.5 brand-text" />
              <h2 className="text-base font-bold text-slate-900">Deadline Radar</h2>
              <Badge tone="slate">{radarItems.length} đầu việc sắp tới</Badge>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-1 text-xs font-semibold brand-text hover:underline cursor-pointer"
            >
              Xem thêm <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {radarItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              Tuyệt vời! Hiện chưa có deadline nào đang chờ xử lý.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {radarItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.target)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 py-3 text-left transition hover:bg-slate-50/80 px-2 -mx-2 rounded-xl cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge
                        tone={
                          item.kind === 'Task'
                            ? 'brand'
                            : item.kind === 'Caption (TT)'
                            ? 'sky'
                            : 'violet'
                        }
                      >
                        {item.kind}
                      </Badge>
                      <span className="truncate text-sm font-semibold text-slate-800">
                        {item.title}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      P.I.C: <span className="font-medium text-slate-700">{item.pic}</span> • Hạn:{' '}
                      {formatDayMonth(item.deadline)}
                    </p>
                  </div>
                  <Badge
                    tone={
                      item.meta.tone === 'late'
                        ? 'rose'
                        : item.meta.tone === 'soon'
                        ? 'amber'
                        : 'emerald'
                    }
                  >
                    {item.meta.tone === 'late' && <AlertTriangle className="h-3 w-3" />}
                    {item.meta.label}
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Brand Kit & Quick Conventions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Palette className="h-4.5 w-4.5 brand-text" />
              <h2 className="text-base font-bold text-slate-900">Quy chuẩn nhanh</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Tùy biến
            </button>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">Tên file public:</span>
              <button
                type="button"
                onClick={() => {
                  const prefix = buildStandardFileName(config.code, '');
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(prefix).catch(() => undefined);
                  }
                  notify(`Đã copy tiền tố: ${prefix}`);
                }}
                title="Bấm để copy tiền tố tên file chuẩn"
                className="inline-flex items-center gap-1.5 rounded bg-white px-2 py-0.5 font-mono font-bold text-slate-800 border border-slate-200 hover:bg-slate-100 cursor-pointer"
              >
                <span>[ĐTN][{config.code}] Tên file</span>
                <Copy className="h-3 w-3 text-slate-400" />
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-500">Hashtag chuẩn:</span>
              <span className="font-bold text-slate-800">{config.hashtag || `#${config.code}`}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-500">Mốc Deadline bài:</span>
              <span className="font-bold text-slate-800">TT −7 ngày • KT −5 ngày</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-500">SLA Feedback / External:</span>
              <span className="font-bold text-slate-800">24h / 3h</span>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-slate-500">Bảng màu chương trình</p>
            <div className="grid grid-cols-2 gap-2">
              {overviewSwatches.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() => onNavigate('guidelines')}
                  className="rounded-xl border border-slate-200 p-2 flex items-center gap-2 text-left transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                >
                  <span
                    className="h-7 w-7 rounded-lg shrink-0 border border-black/5 shadow-xs"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-semibold text-slate-400">{sw.label}</p>
                    <p className="truncate font-mono text-xs font-bold text-slate-800">
                      {sw.hex.toUpperCase()}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('guidelines')}
            className="brand-soft-bg brand-text brand-soft-border flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition hover:opacity-90 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Quy chế & Guideline
          </button>
        </div>
      </div>

      {/* Bottom 2-column grid: Workload + Approval Queue */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Workload */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Tải công việc theo thành viên</h2>
            <span className="text-xs text-slate-500">Đang làm vs Đã xong</span>
          </div>
          {workload.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Chưa có thành viên hoặc task nào.</p>
          ) : (
            <div className="space-y-3">
              {workload.map((w) => {
                const activePct = Math.round((w.active / maxWorkload) * 100);
                const donePct = Math.round((w.done / maxWorkload) * 100);
                return (
                  <div key={w.name}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">{w.name}</span>
                      <span className="text-slate-500">
                        <strong className="text-slate-800">{w.active}</strong> đang chạy •{' '}
                        <span className="text-emerald-600 font-semibold">{w.done} xong</span>
                      </span>
                    </div>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="brand-bg transition-all"
                        style={{ width: `${activePct}%` }}
                      />
                      <div
                        className="bg-emerald-500 transition-all"
                        style={{ width: `${donePct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Content Approval Queue */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4.5 w-4.5 brand-text" />
              <h2 className="text-base font-bold text-slate-900">Hàng đợi duyệt đăng bài</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('content')}
              className="text-xs font-semibold brand-text hover:underline cursor-pointer"
            >
              Mở Content
            </button>
          </div>
          {stats.waitingApproval.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center text-sm text-slate-500">
              <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-500" />
              Mọi bài sắp đăng đều đã được duyệt!
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {stats.waitingApproval.slice(0, 5).map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      <span className="font-mono text-xs text-slate-400 mr-1.5">{p.code}</span>
                      {p.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      Air: {formatDayMonth(p.onAirDate)} • {p.platform} •{' '}
                      {p.submittedToLead ? 'Đã trình Lead' : 'Chưa trình'}
                    </p>
                  </div>
                  {perms.canApproveContent ? (
                    <button
                      type="button"
                      onClick={() => approvePost(p.id)}
                      className="shrink-0 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 cursor-pointer"
                    >
                      Duyệt đăng
                    </button>
                  ) : (
                    <Badge tone="amber">Chờ duyệt</Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Megaphone,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ContentPost, ContentTrackStatus } from '../../types/dashboard';
import {
  formatDayMonth,
  formatShortDate,
  parseLocalDate,
  safeUrl,
  subtractDays,
  toLocalDateString,
  uid,
} from '../../lib/utils';
import {
  ALL_MEMBERS_PIC,
  getNotificationSettings,
  isAllMembersPic,
  isUserMatchingPic,
  isViewerMember,
  resolvePicRecipients,
} from '../../lib/notifications';
import { getPermissions } from '../../lib/permissions';
import { mapContentStatusToTaskStatus, syncContentPostToTasks } from '../../lib/contentTaskSync';
import { buildGoogleCalendarUrl, buildStandardFileName } from '../../lib/googleCalendar';
import { exportContentCsv } from '../../lib/csv';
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

const TRACK_STATUSES: ContentTrackStatus[] = [
  'Chưa bắt đầu',
  'Nhận task',
  'Đang làm',
  'Chờ duyệt',
  'Đã sửa theo feedback',
  'Done',
];

export const ContentPage: React.FC = () => {
  const { user, activeProgram, updateActiveProgram, pushNotification, coreReviewers, notify } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { contentPosts, members, config } = activeProgram;
  const notifSettings = getNotificationSettings(config);
  const [importOpen, setImportOpen] = useState(false);

  const canChangeTrackStatus = (
    post: Pick<ContentPost, 'ttPic' | 'ktPic'>,
    track: 'tt' | 'kt'
  ): boolean => {
    if (!perms.canContribute) return false;
    if (perms.isLeader) return true;
    const pic = (track === 'tt' ? post.ttPic : post.ktPic).trim();
    if (!pic) return perms.isCore;
    return isUserMatchingPic(user, members, pic);
  };

  const canEditPost = (post: Pick<ContentPost, 'ttPic' | 'ktPic'>): boolean => {
    if (!perms.canContribute) return false;
    if (perms.isCore) return true;
    return (
      isUserMatchingPic(user, members, post.ttPic) ||
      isUserMatchingPic(user, members, post.ktPic)
    );
  };

  const [viewMode, setViewMode] = useState<'table' | 'calendar' | 'approval'>('table');
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState('ALL');
  const [showCanceled, setShowCanceled] = useState(false);

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth()); // 0-indexed

  const makeEmptyPost = (): ContentPost => {
    const airDate = toLocalDateString();
    return {
      id: '',
      code: `${config.code}-${String(contentPosts.length + 1).padStart(2, '0')}`,
      onAirDate: airDate,
      title: '',
      orderTeam: 'TTKT',
      direction: '',
      platform: config.platforms[0] || 'Fanpage',
      ttPic: '',
      ttCaptionLink: '',
      ttDeadline: subtractDays(airDate, 7),
      ttStatus: 'Chưa bắt đầu',
      ktPic: '',
      ktAssetLink: '',
      ktDeadline: subtractDays(airDate, 5),
      ktStatus: 'Chưa bắt đầu',
      isImportant: false,
      submittedToLead: false,
      approvedToPost: false,
      isOnAir: false,
      isCanceled: false,
      note: '',
    };
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ContentPost>(makeEmptyPost());
  const [syncToTasks, setSyncToTasks] = useState(true);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contentPosts
      .filter((p) => {
        if (!showCanceled && p.isCanceled) return false;
        if (platformFilter !== 'ALL' && p.platform !== platformFilter) return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.ttPic.toLowerCase().includes(q) ||
          p.ktPic.toLowerCase().includes(q) ||
          p.orderTeam.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.onAirDate.localeCompare(b.onAirDate));
  }, [contentPosts, search, platformFilter, showCanceled]);

  const toggleFlag = (
    id: string,
    field: 'isImportant' | 'submittedToLead' | 'approvedToPost' | 'isOnAir' | 'isCanceled'
  ) => {
    const target = contentPosts.find((p) => p.id === id);
    updateActiveProgram((prev) => ({
      ...prev,
      contentPosts: prev.contentPosts.map((p) =>
        p.id === id ? { ...p, [field]: !p[field] } : p
      ),
    }));
    if (!target) return;
    const nextVal = !target[field];
    if (field === 'submittedToLead' && nextVal) {
      const reviewers = coreReviewers;
      const main = reviewers[0];
      void pushNotification({
        type: 'content_approval',
        title: `[${config.code}] Trình duyệt bài: ${target.code} – ${target.title}`,
        message: `${user?.name || 'Core Team'} vừa chuyển bài sang chờ duyệt (Air: ${formatDayMonth(target.onAirDate)})`,
        recipientName: main?.fullName || 'Leader / Vice-Leader',
        recipientEmail: main?.email || '',
        ccEmails: reviewers.slice(1).map((r) => r.email).filter((e) => e && e.includes('@')),
        actorName: user?.name || 'Core Team',
        relatedId: target.id,
        targetTab: 'content',
        emailSubject: `[${config.code}] Trình duyệt bài: ${target.code}`,
        emailBody: `Bài "${target.title}" (${target.platform}) dự kiến On-Air ngày ${formatDayMonth(target.onAirDate)} đã được trình duyệt.\nVui lòng vào Cổng duyệt trên TTKT Hub để kiểm tra.`,
      });
    }
    if (field === 'approvedToPost' && nextVal) {
      const ttRec = target.ttPic ? resolvePicRecipients(target.ttPic, members, coreReviewers) : null;
      const ktRec = target.ktPic ? resolvePicRecipients(target.ktPic, members, coreReviewers) : null;
      const allEmails: string[] = [];
      const seen = new Set<string>();
      for (const r of [ttRec, ktRec]) {
        if (!r) continue;
        for (const e of [r.recipientEmail, ...r.ccEmails]) {
          const clean = (e || '').trim();
          const key = clean.toLowerCase();
          if (!clean || !clean.includes('@') || seen.has(key)) continue;
          seen.add(key);
          allEmails.push(clean);
        }
      }
      const primary = allEmails[0] || '';
      const cc = allEmails.slice(1);
      const recipName =
        ttRec?.isAll || ktRec?.isAll
          ? 'All (Cả team)'
          : [target.ttPic, target.ktPic].filter(Boolean).join(', ') || 'TTKT Team';
      void pushNotification({
        type: 'content_approval',
        title: `[${config.code}] Đã duyệt đăng: ${target.code} – ${target.title}`,
        message: `${user?.name || 'Lead/Vice'} đã duyệt đăng bài cho lịch ${formatDayMonth(target.onAirDate)}`,
        recipientName: recipName,
        recipientEmail: primary,
        ccEmails: cc,
        actorName: user?.name || 'Lead/Vice',
        relatedId: target.id,
        targetTab: 'content',
        emailSubject: `[${config.code}] Đã duyệt đăng: ${target.code}`,
        emailBody: `Bài "${target.title}" (${target.platform}) đã được DUYỆT ĐĂNG!\nLịch On-Air: ${formatDayMonth(target.onAirDate)}.`,
      });
    }
  };

  const updateTrackStatus = (
    id: string,
    field: 'ttStatus' | 'ktStatus',
    val: ContentTrackStatus
  ) => {
    const target = contentPosts.find((p) => p.id === id);
    if (!target) return;
    const track: 'tt' | 'kt' = field === 'ttStatus' ? 'tt' : 'kt';
    if (!canChangeTrackStatus(target, track)) {
      notify('Chỉ P.I.C phụ trách luồng này (hoặc Leader) mới được đổi trạng thái.', 'error');
      return;
    }
    const mappedStatus = mapContentStatusToTaskStatus(val);
    updateActiveProgram((prev) => ({
      ...prev,
      contentPosts: prev.contentPosts.map((p) => (p.id === id ? { ...p, [field]: val } : p)),
      tasks: prev.tasks.map((t) =>
        t.sourceContentId === id && t.sourceContentTrack === track
          ? { ...t, status: mappedStatus }
          : t
      ),
    }));

    if (
      (val === 'Chờ duyệt' || val === 'Đã sửa theo feedback') &&
      target[field] !== val &&
      notifSettings.notifyOnSubmit
    ) {
      const main = coreReviewers[0];
      const ccEmails = coreReviewers
        .slice(1)
        .map((r) => r.email)
        .filter((e) => e && e.includes('@'));
      const trackLabel = track === 'tt' ? 'Caption (TT)' : 'Ấn phẩm (KT)';
      const picName = track === 'tt' ? target.ttPic : target.ktPic;
      const subject = `[${config.code}] Cần duyệt ${trackLabel}: ${target.code} – ${target.title}`;
      const body = [
        `Xin chào ${main?.fullName || 'Leader / Vice-Leader'},`,
        ``,
        `${user?.name || picName || 'Member'} vừa chuyển luồng ${trackLabel} của bài "${target.title}" (${target.code}) sang "${val}".`,
        `• Kênh: ${target.platform} · On-Air: ${formatDayMonth(target.onAirDate)}`,
        track === 'tt' && target.ttCaptionLink ? `• Link Caption: ${target.ttCaptionLink}` : '',
        track === 'kt' && target.ktAssetLink ? `• Link Ấn phẩm: ${target.ktAssetLink}` : '',
        ``,
        `Vui lòng kiểm tra và feedback trong vòng 24h theo quy chế TTKT nhé!`,
      ]
        .filter(Boolean)
        .join('\n');

      void pushNotification({
        type: 'task_submitted',
        title: subject,
        message: `${user?.name || picName || 'Member'}: ${trackLabel} → "${val}"`,
        recipientName: main?.fullName || 'Leader / Vice-Leader',
        recipientEmail: main?.email || '',
        ccEmails,
        actorName: user?.name || picName || 'Member',
        relatedId: target.id,
        targetTab: 'content',
        emailSubject: subject,
        emailBody: body,
      });
      notify('Đã báo Leader/Vice kiểm tra!', 'info');
    }
  };

  const openAdd = () => {
    setEditing(makeEmptyPost());
    setSyncToTasks(true);
    setModalOpen(true);
  };

  const openEdit = (p: ContentPost) => {
    if (!canEditPost(p)) {
      notify('Bạn chỉ được chỉnh sửa bài đăng có luồng mình phụ trách.', 'error');
      return;
    }
    setEditing({ ...p });
    setSyncToTasks(true);
    setModalOpen(true);
  };

  const savePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing.title.trim()) return;
    const prevPost = editing.id ? contentPosts.find((p) => p.id === editing.id) : undefined;
    if (prevPost && !canEditPost(prevPost)) {
      notify('Bạn chỉ được chỉnh sửa bài đăng có luồng mình phụ trách.', 'error');
      return;
    }

    const saved: ContentPost = {
      ...editing,
      id: editing.id || uid('cp'),
      title: editing.title.trim(),
      ttPic: editing.ttPic.trim(),
      ktPic: editing.ktPic.trim(),
      ttStatus:
        prevPost && prevPost.ttStatus !== editing.ttStatus && !canChangeTrackStatus(prevPost, 'tt')
          ? prevPost.ttStatus
          : editing.ttStatus,
      ktStatus:
        prevPost && prevPost.ktStatus !== editing.ktStatus && !canChangeTrackStatus(prevPost, 'kt')
          ? prevPost.ktStatus
          : editing.ktStatus,
    };

    const defaultReviewer = coreReviewers[0]?.fullName || '';
    updateActiveProgram((prev) => {
      const exists = prev.contentPosts.some((p) => p.id === saved.id);
      const nextPosts = exists
        ? prev.contentPosts.map((p) => (p.id === saved.id ? saved : p))
        : [...prev.contentPosts, saved];
      const nextTasks = syncToTasks
        ? syncContentPostToTasks(saved, prev.tasks, prev.config.taskSections, defaultReviewer)
        : prev.tasks;
      return {
        ...prev,
        contentPosts: nextPosts,
        tasks: nextTasks,
      };
    });

    setModalOpen(false);

    const ttAssigned =
      notifSettings.notifyOnAssign &&
      Boolean(saved.ttPic) &&
      (!prevPost || prevPost.ttPic.trim().toLowerCase() !== saved.ttPic.toLowerCase());
    const ktAssigned =
      notifSettings.notifyOnAssign &&
      Boolean(saved.ktPic) &&
      (!prevPost || prevPost.ktPic.trim().toLowerCase() !== saved.ktPic.toLowerCase());

    const sendContentAssignEmail = async (picName: string, track: 'tt' | 'kt') => {
      const rec = resolvePicRecipients(picName, members, coreReviewers);
      const trackLabel = track === 'tt' ? 'Caption (TT)' : 'Ấn phẩm (KT)';
      const deadline = track === 'tt' ? saved.ttDeadline : saved.ktDeadline;
      const subject = rec.isAll
        ? `[${config.code}] Task chung ${trackLabel} cho cả team: ${saved.code} – ${saved.title}`
        : `[${config.code}] Bạn được giao task ${trackLabel}: ${saved.code} – ${saved.title}`;
      const body = [
        rec.isAll ? 'Xin chào cả team,' : `Xin chào ${picName},`,
        ``,
        rec.isAll
          ? `Cả team vừa có task ${trackLabel} chung trong chương trình ${config.name}:`
          : `Bạn vừa được giao phụ trách ${trackLabel} trong chương trình ${config.name}:`,
        `• Bài đăng: ${saved.code} – ${saved.title}`,
        `• Kênh: ${saved.platform}`,
        `• Ngày On-Air dự kiến: ${saved.onAirDate ? formatShortDate(saved.onAirDate) : 'Chưa đặt'}`,
        `• Deadline ${trackLabel}: ${deadline ? formatShortDate(deadline) : 'Chưa đặt'}`,
        defaultReviewer ? `• Người duyệt (In-charge): ${defaultReviewer}` : '',
        saved.direction ? `• Hướng triển khai: ${saved.direction}` : '',
        ``,
        `Vui lòng vào TTKT Hub kiểm tra task và cập nhật trạng thái sang "Đang làm" nhé!`,
      ]
        .filter(Boolean)
        .join('\n');

      return await pushNotification({
        type: 'task_assigned',
        title: subject,
        message: rec.isAll
          ? `${user?.name || 'Core Team'} đã giao ${trackLabel} cho cả team (${rec.totalCount} email) • Hạn: ${deadline ? formatShortDate(deadline) : '—'}`
          : `${user?.name || 'Core Team'} đã giao ${trackLabel} cho ${picName} • Hạn: ${deadline ? formatShortDate(deadline) : '—'}`,
        recipientName: rec.displayName,
        recipientEmail: rec.recipientEmail,
        ccEmails: rec.ccEmails,
        actorName: user?.name || 'Core Team',
        relatedId: saved.id,
        targetTab: syncToTasks ? 'tasks' : 'content',
        emailSubject: subject,
        emailBody: body,
      });
    };

    const jobs: Promise<Awaited<ReturnType<typeof sendContentAssignEmail>>>[] = [];
    if (ttAssigned) jobs.push(sendContentAssignEmail(saved.ttPic, 'tt'));
    if (ktAssigned) jobs.push(sendContentAssignEmail(saved.ktPic, 'kt'));

    if (jobs.length > 0) {
      const results = await Promise.all(jobs);
      const sentLabels = results
        .filter((r) => r.emailStatus === 'sent' && r.recipientEmail)
        .map((r) => {
          const total = 1 + (r.ccEmails?.length || 0);
          return isAllMembersPic(r.recipientName) || r.recipientName === 'All (Cả team)'
            ? `cả team (${total} email)`
            : r.ccEmails && r.ccEmails.length > 0
            ? `${r.recipientEmail} (+${r.ccEmails.length})`
            : r.recipientEmail;
        });
      const missingNames = results
        .filter((r) => r.emailStatus === 'skipped')
        .map((r) => r.recipientName);
      const failedCount = results.filter((r) => r.emailStatus === 'failed').length;

      if (sentLabels.length > 0 && missingNames.length === 0 && failedCount === 0) {
        notify(`Đã lưu bài đăng & gửi email giao việc tới ${sentLabels.join(', ')}!`);
      } else if (sentLabels.length > 0) {
        notify(
          `Đã gửi email tới ${sentLabels.join(', ')}${missingNames.length ? ` • Chưa có email: ${missingNames.join(', ')}` : ''}`,
          'info'
        );
      } else if (missingNames.length > 0) {
        notify(
          `Đã lưu bài đăng (chưa tìm thấy email cho: ${missingNames.join(', ')})`,
          'info'
        );
      } else {
        notify('Đã lưu bài đăng nhưng gửi email chưa thành công.', failedCount > 0 ? 'error' : 'info');
      }
      return;
    }

    notify(
      syncToTasks
        ? editing.id
          ? 'Đã cập nhật bài đăng & đồng bộ sang Task Tracking!'
          : 'Đã thêm bài đăng & tự tạo task TT/KT trong Task Tracking!'
        : editing.id
        ? 'Đã cập nhật bài đăng.'
        : 'Đã thêm bài đăng mới vào lịch.'
    );
  };

  const deletePost = (id: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      contentPosts: prev.contentPosts.filter((p) => p.id !== id),
      tasks: prev.tasks.filter((t) => t.sourceContentId !== id),
    }));
    notify('Đã xóa bài đăng và task liên kết.');
  };

  // Monthly calendar visualizer data
  const calData = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const startWeekday = (first.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: { day: number | null; dateStr: string; posts: ContentPost[] }[] = [];

    for (let i = 0; i < startWeekday; i++) cells.push({ day: null, dateStr: '', posts: [] });
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const posts = contentPosts.filter((p) => !p.isCanceled && p.onAirDate === dateStr);
      cells.push({ day: d, dateStr, posts });
    }

    const monthPosts = contentPosts.filter((p) => {
      const parsed = parseLocalDate(p.onAirDate);
      return !p.isCanceled && parsed && parsed.getFullYear() === calYear && parsed.getMonth() === calMonth;
    });
    const completed = monthPosts.filter((p) => p.isOnAir).length;
    const rate = monthPosts.length > 0 ? Math.round((completed / monthPosts.length) * 100) : 0;

    return { cells, monthPosts, completed, rate };
  }, [calYear, calMonth, contentPosts]);

  const approvalQueue = useMemo(
    () =>
      contentPosts
        .filter((p) => !p.isCanceled && !p.isOnAir)
        .sort((a, b) => a.onAirDate.localeCompare(b.onAirDate)),
    [contentPosts]
  );

  return (
    <div>
      <SectionHeader
        title="Content Tracking"
        badge={`${contentPosts.filter((p) => p.isOnAir && !p.isCanceled).length}/${contentPosts.filter((p) => !p.isCanceled).length} On-Air`}
        actions={
          <>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              {[
                { key: 'table', label: 'Bảng', icon: Table2 },
                { key: 'calendar', label: 'Lịch', icon: CalendarDays },
                { key: 'approval', label: 'Duyệt', icon: ShieldCheck },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setViewMode(t.key as typeof viewMode)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      viewMode === t.key ? 'brand-soft-bg brand-text' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => exportContentCsv(contentPosts, config.code)}
              className={secondaryBtnCls}
            >
              <Download className="h-4 w-4" /> Xuất CSV
            </button>
            {perms.canContribute && (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className={secondaryBtnCls}
                >
                  <Upload className="h-4 w-4" /> Nhập CSV
                </button>
                <button type="button" onClick={openAdd} className={primaryBtnCls}>
                  <Plus className="h-4 w-4" />
                  Thêm bài đăng
                </button>
              </>
            )}
          </>
        }
      />

      {viewMode === 'table' && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className={`${inputCls} pl-9`}
                placeholder="Tìm mã bài, tiêu đề, PIC, ban đặt..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className={`${inputCls} w-auto min-w-[160px]`}
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
            >
              <option value="ALL">Mọi kênh</option>
              {config.platforms.map((pl) => (
                <option key={pl} value={pl}>{pl}</option>
              ))}
            </select>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={showCanceled}
                onChange={(e) => setShowCanceled(e.target.checked)}
                className="h-4 w-4 accent-slate-700"
              />
              Hiện bài đã hủy
            </label>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Megaphone className="h-6 w-6" />}
              title="Chưa có bài đăng nào"
              description="Thêm bài mới vào Content Calendar — hệ thống tự gợi ý hạn Caption (−7 ngày) và Ấn phẩm (−5 ngày)."
              action={
                <button type="button" onClick={openAdd} className={primaryBtnCls}>
                  <Plus className="h-4 w-4" /> Thêm bài đăng
                </button>
              }
            />
          ) : (
            <>
              {/* Mobile stacked Content Cards (Note #1) */}
              <div className="space-y-3 md:hidden">
                {filtered.map((p) => (
                  <div
                    key={p.id}
                    className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 ${
                      p.isCanceled ? 'opacity-50 line-through' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-slate-500">{p.code}</span>
                          <Badge tone="brand" className="text-[10px] py-0 px-2">Air {formatDayMonth(p.onAirDate)}</Badge>
                          <Badge tone="slate" className="text-[10px] py-0 px-2">{p.platform}</Badge>
                          {p.isImportant && <Badge tone="amber" className="text-[10px] py-0 px-1.5">★</Badge>}
                        </div>
                        <h3 className="mt-1.5 text-sm font-bold text-slate-900">{p.title}</h3>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {canEditPost(p) && (
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {perms.canDeleteRecords && (
                          <button
                            type="button"
                            onClick={() => deletePost(p.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-sky-50/70 p-2.5 space-y-1.5">
                        <p className="text-[10px] font-extrabold uppercase text-sky-700">TT (−7d) · {formatDayMonth(p.ttDeadline)}</p>
                        <p className="truncate text-xs font-semibold text-slate-800">{p.ttPic || 'Chưa gắn PIC'}</p>
                        <select
                          disabled={!canChangeTrackStatus(p, 'tt')}
                          title={!canChangeTrackStatus(p, 'tt') ? 'Chỉ P.I.C luồng TT (hoặc Leader) mới được đổi trạng thái' : undefined}
                          value={p.ttStatus}
                          onChange={(e) => updateTrackStatus(p.id, 'ttStatus', e.target.value as ContentTrackStatus)}
                          className="w-full rounded-lg border border-sky-200 bg-white px-2 py-1 text-[11px] font-semibold disabled:opacity-60"
                        >
                          {TRACK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div className="rounded-xl bg-violet-50/70 p-2.5 space-y-1.5">
                        <p className="text-[10px] font-extrabold uppercase text-violet-700">KT (−5d) · {formatDayMonth(p.ktDeadline)}</p>
                        <p className="truncate text-xs font-semibold text-slate-800">{p.ktPic || 'Chưa gắn PIC'}</p>
                        <select
                          disabled={!canChangeTrackStatus(p, 'kt')}
                          title={!canChangeTrackStatus(p, 'kt') ? 'Chỉ P.I.C luồng KT (hoặc Leader) mới được đổi trạng thái' : undefined}
                          value={p.ktStatus}
                          onChange={(e) => updateTrackStatus(p.id, 'ktStatus', e.target.value as ContentTrackStatus)}
                          className="w-full rounded-lg border border-violet-200 bg-white px-2 py-1 text-[11px] font-semibold disabled:opacity-60"
                        >
                          {TRACK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={!perms.canApproveContent}
                        onClick={() => toggleFlag(p.id, 'submittedToLead')}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold disabled:opacity-55 ${
                          p.submittedToLead ? 'border-sky-200 bg-sky-50 text-sky-700' : 'border-slate-200 bg-white text-slate-500'
                        }`}
                      >
                        {p.submittedToLead ? '✓ Đã trình' : 'Trình'}
                      </button>
                      <button
                        type="button"
                        disabled={!perms.canApproveContent}
                        onClick={() => toggleFlag(p.id, 'approvedToPost')}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold disabled:opacity-55 ${
                          p.approvedToPost ? 'border-violet-200 bg-violet-50 text-violet-700' : 'border-slate-200 bg-white text-slate-500'
                        }`}
                      >
                        {p.approvedToPost ? '✓ Duyệt đăng' : 'Chưa duyệt'}
                      </button>
                      <button
                        type="button"
                        disabled={!perms.canApproveContent}
                        onClick={() => toggleFlag(p.id, 'isOnAir')}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold disabled:opacity-55 ${
                          p.isOnAir ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-500'
                        }`}
                      >
                        {p.isOnAir ? '✓ On-Air' : 'Chờ Air'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop full table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
                <table className="w-full min-w-[1180px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-3">Mã / Air</th>
                    <th className="px-3 py-3">Bài đăng & Kênh</th>
                    <th className="px-3 py-3 bg-sky-50/60">TT · PIC & Hạn (−7d)</th>
                    <th className="px-3 py-3 bg-sky-50/60">TT · Status</th>
                    <th className="px-3 py-3 bg-violet-50/60">KT · PIC & Hạn (−5d)</th>
                    <th className="px-3 py-3 bg-violet-50/60">KT · Status</th>
                    <th className="px-3 py-3 text-center">Quan trọng</th>
                    <th className="px-3 py-3 text-center">Trình duyệt</th>
                    <th className="px-3 py-3 text-center">Duyệt đăng</th>
                    <th className="px-3 py-3 text-center">On-Air</th>
                    <th className="px-3 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((p) => (
                    <tr
                      key={p.id}
                      className={`hover:bg-slate-50/70 ${p.isCanceled ? 'opacity-50 line-through' : ''}`}
                    >
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-mono text-[11px] font-bold text-slate-500">{p.code}</div>
                        <div className="font-bold text-slate-900">{formatDayMonth(p.onAirDate)}</div>
                      </td>
                      <td className="px-3 py-3 max-w-[260px]">
                        <div className="font-bold text-slate-900 text-sm leading-snug">{p.title}</div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Badge tone="slate" className="text-[10px] py-0 px-2">{p.platform}</Badge>
                          <Badge tone="brand" className="text-[10px] py-0 px-2">{p.orderTeam}</Badge>
                        </div>
                      </td>
                      <td className="px-3 py-3 bg-sky-50/30 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{p.ttPic || '—'}</div>
                        <div className="text-[11px] text-slate-500">Hạn: {formatDayMonth(p.ttDeadline)}</div>
                        {p.ttCaptionLink && (
                          <a href={safeUrl(p.ttCaptionLink)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-600 hover:underline">
                            Caption <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </td>
                      <td className="px-3 py-3 bg-sky-50/30">
                        <select
                          disabled={!canChangeTrackStatus(p, 'tt')}
                          title={!canChangeTrackStatus(p, 'tt') ? 'Chỉ P.I.C luồng TT (hoặc Leader) mới được đổi trạng thái' : undefined}
                          value={p.ttStatus}
                          onChange={(e) => updateTrackStatus(p.id, 'ttStatus', e.target.value as ContentTrackStatus)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                        >
                          {TRACK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-3 bg-violet-50/30 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{p.ktPic || '—'}</div>
                        <div className="text-[11px] text-slate-500">Hạn: {formatDayMonth(p.ktDeadline)}</div>
                        {p.ktAssetLink && (
                          <a href={safeUrl(p.ktAssetLink)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[10px] font-bold text-violet-600 hover:underline">
                            Ấn phẩm <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </td>
                      <td className="px-3 py-3 bg-violet-50/30">
                        <select
                          disabled={!canChangeTrackStatus(p, 'kt')}
                          title={!canChangeTrackStatus(p, 'kt') ? 'Chỉ P.I.C luồng KT (hoặc Leader) mới được đổi trạng thái' : undefined}
                          value={p.ktStatus}
                          onChange={(e) => updateTrackStatus(p.id, 'ktStatus', e.target.value as ContentTrackStatus)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                        >
                          {TRACK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          disabled={!perms.canApproveContent}
                          onClick={() => toggleFlag(p.id, 'isImportant')}
                          className={`rounded-lg p-1.5 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                            p.isImportant ? 'text-amber-500 bg-amber-50' : 'text-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          <Star className={`h-4 w-4 ${p.isImportant ? 'fill-amber-400' : ''}`} />
                        </button>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          disabled={!perms.canApproveContent}
                          title={!perms.canApproveContent ? 'Chỉ Leader / Vice-Leader được duyệt bài' : undefined}
                          checked={p.submittedToLead}
                          onChange={() => toggleFlag(p.id, 'submittedToLead')}
                          className="h-4 w-4 accent-sky-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        />
                      </td>
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          disabled={!perms.canApproveContent}
                          title={!perms.canApproveContent ? 'Chỉ Leader / Vice-Leader được duyệt bài' : undefined}
                          checked={p.approvedToPost}
                          onChange={() => toggleFlag(p.id, 'approvedToPost')}
                          className="h-4 w-4 accent-violet-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        />
                      </td>
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          disabled={!perms.canApproveContent}
                          title={!perms.canApproveContent ? 'Chỉ Leader / Vice-Leader được duyệt bài' : undefined}
                          checked={p.isOnAir}
                          onChange={() => toggleFlag(p.id, 'isOnAir')}
                          className="h-4 w-4 accent-emerald-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        />
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        {canEditPost(p) && (
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {perms.canDeleteRecords && (
                          <button
                            type="button"
                            onClick={() => deletePost(p.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </>
      )}

      {viewMode === 'calendar' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (calMonth === 0) {
                    setCalMonth(11);
                    setCalYear((y) => y - 1);
                  } else setCalMonth((m) => m - 1);
                }}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[130px] text-center text-sm font-extrabold text-slate-900">
                Tháng {calMonth + 1} / {calYear}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (calMonth === 11) {
                    setCalMonth(0);
                    setCalYear((y) => y + 1);
                  } else setCalMonth((m) => m + 1);
                }}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <Badge tone="emerald">Hoàn thành: {calData.completed}</Badge>
              <Badge tone="amber">Chưa đăng: {calData.monthPosts.length - calData.completed}</Badge>
              <Badge tone="brand">Tỷ lệ On-Air: {calData.rate}%</Badge>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
            <div className="min-w-[700px]">
              <div className="grid grid-cols-7 gap-1.5 pb-2 text-center text-xs font-bold text-slate-400">
                {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {calData.cells.map((cell, i) => {
                  const isToday = cell.dateStr === toLocalDateString();
                  return (
                    <div
                      key={i}
                      className={`min-h-[96px] rounded-xl border p-1.5 ${
                        cell.day === null
                          ? 'border-transparent bg-slate-50/40'
                          : isToday
                          ? 'border-[var(--brand-primary)] brand-soft-bg'
                          : 'border-slate-100 bg-white'
                      }`}
                    >
                      {cell.day !== null && (
                        <>
                          <div
                            className={`mb-1 text-right text-[11px] font-bold ${
                              isToday ? 'brand-text' : 'text-slate-400'
                            }`}
                          >
                            {cell.day}
                          </div>
                          <div className="space-y-1">
                            {cell.posts.map((p) => {
                              const editable = canEditPost(p);
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  disabled={!editable}
                                  onClick={() => editable && openEdit(p)}
                                  className={`block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[10px] font-bold transition ${
                                    editable ? 'cursor-pointer' : 'cursor-default opacity-85'
                                  } ${
                                    p.isOnAir
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : p.approvedToPost
                                      ? 'bg-violet-100 text-violet-800'
                                      : p.isImportant
                                      ? 'brand-soft-bg brand-text'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                  title={p.title}
                                >
                                  {p.isOnAir ? '✓ ' : p.isImportant ? '★ ' : ''}
                                  {p.title}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {viewMode === 'approval' && (
        <div className="space-y-3">
          {approvalQueue.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6 text-emerald-500" />}
              title="Cổng duyệt đang trống"
              description="Tất cả bài đăng chưa hủy đều đã được On-Air!"
            />
          ) : (
            approvalQueue.map((p) => (
              <div
                key={p.id}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-400">{p.code}</span>
                    {p.isImportant && <Badge tone="amber">★ Quan trọng</Badge>}
                    <Badge tone="slate">{p.platform}</Badge>
                    <span className="text-xs font-semibold text-slate-500">
                      Air: {formatDayMonth(p.onAirDate)}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{p.title}</h3>
                  <p className="text-xs text-slate-500">
                    TT: {p.ttPic || '—'} ({p.ttStatus}) • KT: {p.ktPic || '—'} ({p.ktStatus})
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!perms.canApproveContent}
                    onClick={() => toggleFlag(p.id, 'submittedToLead')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 ${
                      p.submittedToLead
                        ? 'border-sky-200 bg-sky-50 text-sky-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {p.submittedToLead ? '✓ Đã trình' : 'Trình duyệt'}
                  </button>
                  <button
                    type="button"
                    disabled={!perms.canApproveContent}
                    onClick={() => toggleFlag(p.id, 'approvedToPost')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 ${
                      p.approvedToPost
                        ? 'border-violet-200 bg-violet-50 text-violet-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {p.approvedToPost ? '✓ Đã duyệt đăng' : 'Duyệt đăng'}
                  </button>
                  <button
                    type="button"
                    disabled={!perms.canApproveContent}
                    onClick={() => toggleFlag(p.id, 'isOnAir')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 ${
                      p.isOnAir
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {p.isOnAir ? '✓ On-Air' : 'Đánh dấu Air'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Content Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing.id ? 'Chỉnh sửa bài đăng' : 'Thêm bài đăng Content Calendar'}
        size="lg"
      >
        <form onSubmit={savePost} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className={labelCls}>Mã bài</label>
              <input
                className={`${inputCls} font-mono uppercase`}
                value={editing.code}
                onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Tiêu đề bài đăng *</label>
              <input
                required
                className={inputCls}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Ngày On-Air *</label>
              <input
                required
                type="date"
                className={inputCls}
                value={editing.onAirDate}
                onChange={(e) => {
                  const air = e.target.value;
                  setEditing({
                    ...editing,
                    onAirDate: air,
                    ttDeadline: air ? subtractDays(air, 7) : editing.ttDeadline,
                    ktDeadline: air ? subtractDays(air, 5) : editing.ktDeadline,
                  });
                }}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Team đặt hàng</label>
              <select
                className={inputCls}
                value={editing.orderTeam}
                onChange={(e) => setEditing({ ...editing, orderTeam: e.target.value })}
              >
                <option value="TTKT">TTKT (Nội bộ)</option>
                {config.externalTeams.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Kênh đăng (Platform)</label>
              <select
                className={inputCls}
                value={editing.platform}
                onChange={(e) => setEditing({ ...editing, platform: e.target.value })}
              >
                {config.platforms.map((pl) => (
                  <option key={pl} value={pl}>{pl}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-sky-100 bg-sky-50/50 p-3.5">
              <p className="text-xs font-extrabold uppercase text-sky-700">Luồng Truyền thông (Caption)</p>
              <input
                list="cc-members"
                className={inputCls}
                placeholder="PIC Caption"
                value={editing.ttPic}
                onChange={(e) => setEditing({ ...editing, ttPic: e.target.value })}
              />
              <input
                type="date"
                className={inputCls}
                value={editing.ttDeadline}
                onChange={(e) => setEditing({ ...editing, ttDeadline: e.target.value })}
              />
              <select
                disabled={Boolean(editing.id) && !canChangeTrackStatus(contentPosts.find((p) => p.id === editing.id) || editing, 'tt')}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-400`}
                value={editing.ttStatus}
                onChange={(e) => setEditing({ ...editing, ttStatus: e.target.value as ContentTrackStatus })}
              >
                {TRACK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input
                className={inputCls}
                placeholder="Link Google Docs caption"
                value={editing.ttCaptionLink}
                onChange={(e) => setEditing({ ...editing, ttCaptionLink: e.target.value })}
              />
            </div>

            <div className="space-y-3 rounded-xl border border-violet-100 bg-violet-50/50 p-3.5">
              <p className="text-xs font-extrabold uppercase text-violet-700">Luồng Kỹ thuật (Ấn phẩm)</p>
              <input
                list="cc-members"
                className={inputCls}
                placeholder="PIC Design / Video"
                value={editing.ktPic}
                onChange={(e) => setEditing({ ...editing, ktPic: e.target.value })}
              />
              <input
                type="date"
                className={inputCls}
                value={editing.ktDeadline}
                onChange={(e) => setEditing({ ...editing, ktDeadline: e.target.value })}
              />
              <select
                disabled={Boolean(editing.id) && !canChangeTrackStatus(contentPosts.find((p) => p.id === editing.id) || editing, 'kt')}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-400`}
                value={editing.ktStatus}
                onChange={(e) => setEditing({ ...editing, ktStatus: e.target.value as ContentTrackStatus })}
              >
                {TRACK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input
                className={inputCls}
                placeholder="Link Drive ấn phẩm / video"
                value={editing.ktAssetLink}
                onChange={(e) => setEditing({ ...editing, ktAssetLink: e.target.value })}
              />
            </div>
          </div>
          <datalist id="cc-members">
            <option value={ALL_MEMBERS_PIC}>All (Tất cả mọi người)</option>
            {members.filter((m) => !isViewerMember(m)).map((m) => (
              <option key={m.id} value={m.fullName} />
            ))}
          </datalist>

          <div>
            <label className={labelCls}>Hướng triển khai / Ghi chú</label>
            <textarea
              rows={2}
              className={inputCls}
              value={editing.direction}
              onChange={(e) => setEditing({ ...editing, direction: e.target.value })}
            />
          </div>

          <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
            {[
              { key: 'isImportant', label: 'Quan trọng ★' },
              { key: 'submittedToLead', label: 'Đã trình duyệt' },
              { key: 'approvedToPost', label: 'Đã duyệt đăng' },
              { key: 'isOnAir', label: 'Đã On-Air' },
              { key: 'isCanceled', label: 'Hủy bài' },
            ].map((flag) => (
              <label key={flag.key} className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={!perms.canApproveContent}
                  checked={Boolean(editing[flag.key as keyof ContentPost])}
                  onChange={(e) =>
                    setEditing({ ...editing, [flag.key]: e.target.checked })
                  }
                  className="h-4 w-4 accent-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                />
                {flag.label}
              </label>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs font-semibold text-sky-900">
            <input
              type="checkbox"
              checked={syncToTasks}
              onChange={(e) => setSyncToTasks(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand-primary)]"
            />
            <span>Tự đồng bộ sang Task Tracking (Caption TT &amp; Ấn phẩm KT)</span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const fname = buildStandardFileName(
                    config.code,
                    `${editing.code ? `${editing.code} - ` : ''}${editing.title || 'Bai-dang'}`
                  );
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(fname).catch(() => undefined);
                  }
                  notify(`Đã copy: ${fname}`);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" /> Copy tên file Drive
              </button>
              {editing.onAirDate && (
                <a
                  href={buildGoogleCalendarUrl({
                    title: `[${config.code}] On-Air: ${editing.code} – ${editing.title || 'Bài đăng'}`,
                    details: [
                      `Kênh: ${editing.platform}`,
                      editing.ttPic ? `Caption (TT): ${editing.ttPic}` : '',
                      editing.ktPic ? `Ấn phẩm (KT): ${editing.ktPic}` : '',
                      editing.direction || '',
                    ]
                      .filter(Boolean)
                      .join('\n'),
                    allDayDate: editing.onAirDate,
                  })}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <CalendarPlus className="h-3.5 w-3.5 brand-text" /> Google Calendar
                </a>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" className={secondaryBtnCls} onClick={() => setModalOpen(false)}>
                Hủy
              </button>
              <button type="submit" className={primaryBtnCls}>
                Lưu
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <ImportCsvModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        kind="content"
        programCode={config.code}
        defaultSection={config.taskSections[0] || 'Core Team'}
        existingContentCount={contentPosts.length}
        onConfirmContent={(items) => {
          const defaultReviewer = coreReviewers[0]?.fullName || '';
          updateActiveProgram((prev) => ({
            ...prev,
            contentPosts: [...prev.contentPosts, ...items],
            tasks: items.reduce(
              (acc, item) =>
                syncContentPostToTasks(item, acc, prev.config.taskSections, defaultReviewer),
              prev.tasks
            ),
          }));
          notify(`Đã nhập ${items.length} bài đăng & đồng bộ sang Task Tracking!`);
        }}
      />
    </div>
  );
};

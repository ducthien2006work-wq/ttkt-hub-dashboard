import React, { useMemo, useState } from 'react';
import {
  Bell,
  CalendarPlus,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  KanbanSquare,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  FeedbackStatus,
  NotificationItem,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from '../../types/dashboard';
import {
  formatShortDate,
  getDeadlineMeta,
  safeUrl,
  toLocalDateString,
  uid,
} from '../../lib/utils';
import {
  ALL_MEMBERS_PIC,
  ALL_SECTIONS_VALUE,
  findMemberByName,
  formatPicNames,
  getNotificationSettings,
  isAllMembersPic,
  isAllSection,
  isUserMatchingPic,
  isViewerMember,
  parsePicNames,
  resolvePicRecipients,
} from '../../lib/notifications';
import { getPermissions } from '../../lib/permissions';
import { syncTaskChangeBackToContent } from '../../lib/contentTaskSync';
import { buildGoogleCalendarUrl, buildStandardFileName } from '../../lib/googleCalendar';
import { exportTasksCsv } from '../../lib/csv';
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

const STATUS_LIST: TaskStatus[] = [
  'Nhận task',
  'Đang làm',
  'Chờ duyệt',
  'Đã sửa theo feedback',
  'Done',
];

const FEEDBACK_LIST: FeedbackStatus[] = [
  'Chưa feedback',
  'Đang feedback',
  'Cần sửa',
  'Đã duyệt',
];

const emptyTask = (defaultSection: string): TaskItem => ({
  id: '',
  section: defaultSection,
  priority: 'Medium',
  name: '',
  pic: '',
  reviewer: '',
  description: '',
  refLink: '',
  dateStart: toLocalDateString(),
  deadlineFinal: '',
  feedbackStatus: 'Chưa feedback',
  feedbackNote: '',
  status: 'Nhận task',
  outputLink: '',
  note: '',
});

export const TasksPage: React.FC = () => {
  const { user, activeProgram, updateActiveProgram, pushNotification, coreReviewers, notify } = useWorkspace();
  const perms = getPermissions(user?.role || 'Viewer');
  const { tasks, members, config } = activeProgram;
  const notifSettings = getNotificationSettings(config);
  const [importOpen, setImportOpen] = useState(false);

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [picFilter, setPicFilter] = useState('ALL');
  const [onlyLate, setOnlyLate] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaskItem>(emptyTask(config.taskSections[0] || 'Core Team'));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (sectionFilter === '__SECTION_ALL__') {
        if (!isAllSection(t.section)) return false;
      } else if (sectionFilter !== 'ALL' && t.section !== sectionFilter) {
        return false;
      }
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (picFilter === '__TEAM_ALL__') {
        if (!isAllMembersPic(t.pic)) return false;
      } else if (
        picFilter !== 'ALL' &&
        !parsePicNames(t.pic).some((n) => n.toLowerCase() === picFilter.toLowerCase())
      ) {
        return false;
      }
      if (onlyLate && (t.status === 'Done' || getDeadlineMeta(t.deadlineFinal, false).tone !== 'late')) {
        return false;
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.pic.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [tasks, search, sectionFilter, priorityFilter, statusFilter, picFilter, onlyLate]);

  const canChangeTaskStatus = (task: Pick<TaskItem, 'pic' | 'section'>): boolean => {
    if (!perms.canContribute) return false;
    if (perms.isLeader) return true;
    const effectivePic = task.pic.trim() || (isAllSection(task.section) ? ALL_MEMBERS_PIC : '');
    if (!effectivePic) return perms.isCore;
    return isUserMatchingPic(user, members, effectivePic);
  };

  const canEditTask = (task: Pick<TaskItem, 'pic' | 'section'>): boolean => {
    if (!perms.canContribute) return false;
    if (perms.isCore) return true;
    const effectivePic = task.pic.trim() || (isAllSection(task.section) ? ALL_MEMBERS_PIC : '');
    return isUserMatchingPic(user, members, effectivePic);
  };

  const editingOrigin = editing.id ? tasks.find((t) => t.id === editing.id) : undefined;
  const isEditingExistingAsMember = Boolean(editingOrigin && !perms.isCore);
  const canEditCurrentModalStatus = !editingOrigin || canChangeTaskStatus(editingOrigin);

  const openAdd = (presetStatus?: TaskStatus) => {
    const fresh = emptyTask(config.taskSections[0] || 'Core Team');
    if (presetStatus) fresh.status = presetStatus;
    if (coreReviewers[0]) fresh.reviewer = coreReviewers[0].fullName;
    setEditing(fresh);
    setModalOpen(true);
  };

  const openEdit = (task: TaskItem) => {
    if (!canEditTask(task)) {
      notify('Bạn chỉ được chỉnh sửa task do mình phụ trách.', 'error');
      return;
    }
    setEditing({ ...task });
    setModalOpen(true);
  };

  const notifyTaskAssigned = async (task: TaskItem): Promise<NotificationItem | null> => {
    if (!notifSettings.notifyOnAssign || !task.pic.trim()) return null;
    const rec = resolvePicRecipients(task.pic, members, coreReviewers);
    const isMulti = !rec.isAll && parsePicNames(task.pic).length > 1;
    const subject = rec.isAll
      ? `[${config.code}] Task chung cho cả team: ${task.name}`
      : isMulti
      ? `[${config.code}] Task phối hợp mới: ${task.name}`
      : `[${config.code}] Bạn được giao task mới: ${task.name}`;
    const body = [
      rec.isAll
        ? 'Xin chào cả team,'
        : isMulti
        ? `Xin chào ${rec.displayName},`
        : `Xin chào ${task.pic},`,
      ``,
      rec.isAll
        ? `Cả team vừa có task chung mới trong chương trình ${config.name}:`
        : isMulti
        ? `Các bạn vừa được giao phối hợp thực hiện task mới trong chương trình ${config.name}:`
        : `Bạn vừa được giao task mới trong chương trình ${config.name}:`,
      `• Task: ${task.name} (${task.section})`,
      `• Mức ưu tiên: ${task.priority}`,
      `• Deadline: ${task.deadlineFinal ? formatShortDate(task.deadlineFinal) : 'Chưa đặt'}`,
      task.reviewer ? `• Người duyệt (In-charge): ${task.reviewer}` : '',
      task.description ? `• Mô tả: ${task.description}` : '',
      ``,
      `Vui lòng xác nhận nhận task và chuyển trạng thái sang "Đang làm" trên TTKT Hub.`,
    ]
      .filter(Boolean)
      .join('\n');

    return await pushNotification({
      type: 'task_assigned',
      title: subject,
      message: rec.isAll
        ? `${user?.name || 'Core Team'} đã giao task chung cho cả team (${rec.totalCount} email) • Hạn: ${task.deadlineFinal ? formatShortDate(task.deadlineFinal) : '—'}`
        : isMulti
        ? `${user?.name || 'Core Team'} đã giao cho ${rec.displayName} (${rec.totalCount} email) • Hạn: ${task.deadlineFinal ? formatShortDate(task.deadlineFinal) : '—'}`
        : `${user?.name || 'Core Team'} đã giao cho ${task.pic} • Hạn: ${task.deadlineFinal ? formatShortDate(task.deadlineFinal) : '—'}`,
      recipientName: rec.displayName,
      recipientEmail: rec.recipientEmail,
      ccEmails: rec.ccEmails,
      actorName: user?.name || 'Core Team',
      relatedId: task.id,
      targetTab: 'tasks',
      emailSubject: subject,
      emailBody: body,
    });
  };

  const notifyTaskSubmitted = (task: TaskItem, reason: string) => {
    if (!notifSettings.notifyOnSubmit) return;
    const targetReviewer = task.reviewer
      ? findMemberByName(coreReviewers, task.reviewer) || findMemberByName(members, task.reviewer)
      : undefined;
    const fallbackList = coreReviewers;
    const mainRecipient = targetReviewer || fallbackList[0];
    const ccEmails = targetReviewer
      ? []
      : fallbackList.slice(1).map((r) => r.email).filter((e) => e && e.includes('@'));

    const recipientName = mainRecipient?.fullName || task.reviewer || 'Leader / Vice-Leader';
    const recipientEmail = mainRecipient?.email || '';
    const subject = `[${config.code}] Cần duyệt task: ${task.name}`;
    const body = [
      `Xin chào ${recipientName},`,
      ``,
      `Thành viên ${user?.name || task.pic || 'Member'} vừa cập nhật task "${task.name}":`,
      `• Lý do thông báo: ${reason}`,
      `• Trạng thái hiện tại: ${task.status}`,
      task.outputLink ? `• Link sản phẩm (Output): ${task.outputLink}` : '• Chưa gắn link Output.',
      ``,
      `Vui lòng kiểm tra và feedback trong vòng 24h theo quy chế TTKT nhé!`,
    ].join('\n');

    void pushNotification({
      type: 'task_submitted',
      title: subject,
      message: `${user?.name || task.pic}: ${reason}${task.outputLink ? ' (đã đính link Output)' : ''}`,
      recipientName,
      recipientEmail,
      ccEmails,
      actorName: user?.name || task.pic,
      relatedId: task.id,
      targetTab: 'tasks',
      emailSubject: subject,
      emailBody: body,
    });
  };

  const notifyTaskFeedback = (task: TaskItem) => {
    if (!notifSettings.notifyOnFeedback || !task.pic) return;
    const rec = resolvePicRecipients(
      task.pic,
      members,
      coreReviewers,
      task.feedbackStatus === 'Cần sửa'
    );
    const subject = `[${config.code}] Feedback (${task.feedbackStatus}): ${task.name}`;
    const body = [
      rec.isAll ? 'Xin chào cả team,' : `Xin chào ${task.pic},`,
      ``,
      `${user?.name || 'Lead/Vice'} vừa cập nhật feedback cho task "${task.name}":`,
      `• Trạng thái Feedback: ${task.feedbackStatus}`,
      task.feedbackNote ? `• Nội dung góp ý: ${task.feedbackNote}` : '',
      ``,
      `Vui lòng kiểm tra và chỉnh sửa theo đúng quy chế (trong 24h) nếu cần.`,
    ]
      .filter(Boolean)
      .join('\n');

    void pushNotification({
      type: 'task_feedback',
      title: subject,
      message: `Feedback: ${task.feedbackStatus}${task.feedbackNote ? ` — ${task.feedbackNote}` : ''}`,
      recipientName: rec.displayName,
      recipientEmail: rec.recipientEmail,
      ccEmails: rec.ccEmails,
      actorName: user?.name || 'Core Team',
      relatedId: task.id,
      targetTab: 'tasks',
      emailSubject: subject,
      emailBody: body,
    });
  };

  const remindTaskNow = async (task: TaskItem) => {
    const effectivePic =
      task.pic.trim() || (isAllSection(task.section) ? ALL_MEMBERS_PIC : '');
    if (!effectivePic) {
      notify(
        'Task chưa gắn P.I.C! Hãy bấm Sửa và chọn người phụ trách hoặc "All (Cả team)" trước khi gửi nhắc hạn.',
        'error'
      );
      return;
    }

    const meta = getDeadlineMeta(task.deadlineFinal, task.status === 'Done');
    const isLate = meta.tone === 'late';
    const rec = resolvePicRecipients(
      effectivePic,
      members,
      coreReviewers,
      isLate && notifSettings.ccBackupOnOverdue
    );
    if (!rec.recipientEmail) {
      notify(
        'Không tìm thấy email hợp lệ của P.I.C (lưu ý: tài khoản Viewer không nhận email).',
        'error'
      );
      return;
    }

    const subject = `[${config.code}] Nhắc hạn task (${meta.label}): ${task.name}`;
    const body = [
      rec.isAll ? 'Xin chào cả team,' : `Xin chào ${effectivePic},`,
      ``,
      `${user?.name || 'Core Team'} nhắc tiến độ cho task "${task.name}":`,
      `• Tình trạng hạn: ${meta.label} (${formatShortDate(task.deadlineFinal)})`,
      `• Status hiện tại: ${task.status}`,
      !rec.isAll && isLate && rec.ccEmails.length > 0
        ? `• Đã CC liên lạc dự phòng: ${rec.ccEmails.join(', ')}`
        : '',
      ``,
      `Bạn cập nhật sớm hoặc nhắn Lead/Vice nếu gặp khó khăn nhé!`,
    ]
      .filter(Boolean)
      .join('\n');

    const res = await pushNotification({
      type: isLate ? 'task_overdue' : 'task_due_soon',
      title: subject,
      message: `Đã gửi nhắc hạn tới ${rec.isAll ? 'All (Cả team)' : effectivePic} (${meta.label})`,
      recipientName: rec.displayName,
      recipientEmail: rec.recipientEmail,
      ccEmails: rec.ccEmails,
      actorName: user?.name || 'Core Team',
      relatedId: task.id,
      targetTab: 'tasks',
      emailSubject: subject,
      emailBody: body,
    });

    if (res.emailStatus === 'sent') {
      const total = 1 + (res.ccEmails?.length || 0);
      if (rec.isAll) {
        notify(`Đã gửi email nhắc hạn tới tất cả ${total} thành viên!`);
      } else if (total > 1) {
        notify(`Đã gửi email nhắc hạn tới ${total} thành viên (${rec.displayName})!`);
      } else {
        notify(`Đã gửi email nhắc hạn tới ${res.recipientEmail}!`);
      }
      return;
    }

    notify(
      `Đã tạo thông báo trong app nhưng chưa gửi được email (${res.emailNote || res.emailStatus}).`,
      res.emailStatus === 'failed' ? 'error' : 'info'
    );
  };

  const saveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing.name.trim()) return;
    const prevTask = editing.id ? tasks.find((t) => t.id === editing.id) : undefined;
    if (prevTask && !canEditTask(prevTask)) {
      notify('Bạn chỉ được chỉnh sửa task do mình phụ trách.', 'error');
      return;
    }

    const parsedCleanPic = formatPicNames(parsePicNames(editing.pic));
    const cleanPic =
      !parsedCleanPic && isAllSection(editing.section) ? ALL_MEMBERS_PIC : parsedCleanPic;
    const safeStatus =
      prevTask && prevTask.status !== editing.status && !canChangeTaskStatus(prevTask)
        ? prevTask.status
        : editing.status;

    const saved: TaskItem = prevTask && !perms.isCore
      ? {
          ...prevTask,
          status: safeStatus,
          description: editing.description,
          refLink: editing.refLink,
          outputLink: editing.outputLink,
          note: editing.note,
        }
      : {
          ...editing,
          id: editing.id || uid('t'),
          name: editing.name.trim(),
          pic: cleanPic,
          status: safeStatus,
        };

    updateActiveProgram((prev) => {
      const exists = prev.tasks.some((t) => t.id === saved.id);
      return {
        ...prev,
        tasks: exists ? prev.tasks.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...prev.tasks],
        contentPosts: syncTaskChangeBackToContent(saved, prev.contentPosts),
      };
    });

    setModalOpen(false);

    const picChanged =
      Boolean(saved.pic) &&
      (!prevTask ||
        formatPicNames(parsePicNames(prevTask.pic)).toLowerCase() !== saved.pic.toLowerCase());

    if (
      prevTask &&
      (prevTask.outputLink !== saved.outputLink ||
        (prevTask.status !== saved.status &&
          (saved.status === 'Chờ duyệt' || saved.status === 'Đã sửa theo feedback')))
    ) {
      const reason =
        prevTask.outputLink !== saved.outputLink && saved.outputLink
          ? 'Đính kèm link Output mới'
          : `Chuyển trạng thái sang "${saved.status}"`;
      notifyTaskSubmitted(saved, reason);
    }
    if (
      prevTask &&
      (prevTask.feedbackStatus !== saved.feedbackStatus || prevTask.feedbackNote !== saved.feedbackNote) &&
      perms.canGiveFeedback
    ) {
      notifyTaskFeedback(saved);
    }

    if (picChanged) {
      const assignRes = await notifyTaskAssigned(saved);
      if (assignRes?.emailStatus === 'sent') {
        const total = 1 + (assignRes.ccEmails?.length || 0);
        if (isAllMembersPic(saved.pic)) {
          notify(`Đã giao task & gửi email tới tất cả ${total} thành viên!`);
        } else if (total > 1) {
          notify(`Đã giao task & gửi email tới ${total} thành viên (${saved.pic})!`);
        } else {
          notify(`Đã giao task & gửi email tới ${assignRes.recipientEmail}!`);
        }
      } else if (assignRes?.emailStatus === 'skipped') {
        notify(
          `Đã giao task cho ${saved.pic} (chưa tìm thấy email thành viên trong danh sách Nhân sự).`,
          'info'
        );
      } else if (assignRes) {
        notify(
          `Đã lưu task (${assignRes.emailNote || 'chưa gửi được email'}).`,
          assignRes.emailStatus === 'failed' ? 'error' : 'info'
        );
      } else {
        notify(editing.id ? 'Đã cập nhật task.' : 'Đã thêm task mới.');
      }
      return;
    }

    notify(editing.id ? 'Đã cập nhật task & gửi thông báo liên quan.' : 'Đã thêm task mới.');
  };

  const updateInline = (id: string, patch: Partial<TaskItem>) => {
    const prevTask = tasks.find((t) => t.id === id);
    if (!prevTask) return;
    if (patch.status !== undefined && !canChangeTaskStatus(prevTask)) {
      notify('Chỉ P.I.C của task (hoặc Leader) mới được đổi trạng thái task này.', 'error');
      return;
    }
    if (patch.feedbackStatus !== undefined && !perms.canGiveFeedback) {
      notify('Chỉ Leader / Vice-Leader được cập nhật Feedback.', 'error');
      return;
    }
    updateActiveProgram((prev) => {
      const nextTasks = prev.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t));
      const updatedOne = nextTasks.find((t) => t.id === id);
      return {
        ...prev,
        tasks: nextTasks,
        contentPosts: updatedOne
          ? syncTaskChangeBackToContent(updatedOne, prev.contentPosts)
          : prev.contentPosts,
      };
    });
    const updated = { ...prevTask, ...patch };
    if (patch.status && (patch.status === 'Chờ duyệt' || patch.status === 'Đã sửa theo feedback') && prevTask.status !== patch.status) {
      notifyTaskSubmitted(updated, `Chuyển trạng thái sang "${patch.status}"`);
      notify(`Đã báo ${updated.reviewer || 'Lead/Vice-Leader'} kiểm tra task!`, 'info');
    }
    if (patch.feedbackStatus && prevTask.feedbackStatus !== patch.feedbackStatus) {
      notifyTaskFeedback(updated);
      notify(`Đã gửi thông báo feedback (${patch.feedbackStatus}) tới ${updated.pic || 'P.I.C'}!`, 'info');
    }
  };

  const deleteTask = (id: string) => {
    updateActiveProgram((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
    notify('Đã xóa task.');
  };

  const priorityTone = (p: TaskPriority) =>
    p === 'High' ? 'rose' : p === 'Medium' ? 'amber' : 'slate';

  const statusTone = (s: TaskStatus) =>
    s === 'Done'
      ? 'emerald'
      : s === 'Chờ duyệt'
      ? 'violet'
      : s === 'Đã sửa theo feedback'
      ? 'sky'
      : s === 'Đang làm'
      ? 'brand'
      : 'slate';

  const deadlineTone = (tone: string) =>
    tone === 'late' ? 'rose' : tone === 'soon' ? 'amber' : tone === 'done' ? 'emerald' : 'slate';

  const customSections = useMemo(
    () => config.taskSections.filter((s) => !isAllSection(s)),
    [config.taskSections]
  );

  const assignableMembers = useMemo(
    () => members.filter((m) => !isViewerMember(m)),
    [members]
  );

  const allPics = useMemo(() => {
    const set = new Set<string>(assignableMembers.map((m) => m.fullName));
    tasks.forEach((t) => parsePicNames(t.pic).forEach((n) => set.add(n)));
    return [...set].filter((p) => !isAllMembersPic(p));
  }, [assignableMembers, tasks]);

  const allMembersEmailCount = useMemo(
    () => resolvePicRecipients(ALL_MEMBERS_PIC, members, coreReviewers).totalCount,
    [coreReviewers, members]
  );

  const selectedModalPics = useMemo(() => parsePicNames(editing.pic), [editing.pic]);
  const modalResolvedRecipients = useMemo(
    () => resolvePicRecipients(editing.pic, members, coreReviewers),
    [coreReviewers, editing.pic, members]
  );

  const toggleModalPicMember = (fullName: string) => {
    if (isEditingExistingAsMember) return;
    if (isAllMembersPic(editing.pic)) {
      setEditing({ ...editing, pic: fullName });
      return;
    }
    const lower = fullName.trim().toLowerCase();
    const current = parsePicNames(editing.pic);
    const exists = current.some((n) => n.toLowerCase() === lower);
    const next = exists
      ? current.filter((n) => n.toLowerCase() !== lower)
      : [...current, fullName];
    setEditing({ ...editing, pic: formatPicNames(next) });
  };

  const renderPicDisplay = (pic: string, compact = false) => {
    if (!pic || !pic.trim()) {
      return (
        <span className={compact ? 'truncate font-medium' : 'text-slate-400'}>
          {compact ? 'Chưa gắn P.I.C' : '—'}
        </span>
      );
    }
    if (isAllMembersPic(pic)) {
      return (
        <Badge tone="violet" className={compact ? 'text-[10px] px-2 py-0' : undefined}>
          All · Cả team
        </Badge>
      );
    }
    const names = parsePicNames(pic);
    if (names.length <= 1) {
      return compact ? (
        <span className="truncate font-medium">{names[0] || pic}</span>
      ) : (
        <strong className="text-slate-700 font-medium">{names[0] || pic}</strong>
      );
    }
    const visible = compact ? names.slice(0, 2) : names;
    const extraCount = compact ? Math.max(0, names.length - visible.length) : 0;
    return (
      <div className="flex flex-wrap items-center gap-1" title={names.join(', ')}>
        {visible.map((name) => (
          <span
            key={name}
            className={`inline-flex items-center rounded-md border border-slate-200 bg-slate-100 font-semibold text-slate-700 ${
              compact ? 'px-1.5 py-0 text-[10px]' : 'px-2 py-0.5 text-[11px]'
            }`}
          >
            {name}
          </span>
        ))}
        {extraCount > 0 && (
          <span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-1.5 py-0 text-[10px] font-bold text-slate-500">
            +{extraCount}
          </span>
        )}
      </div>
    );
  };

  return (
    <div>
      <SectionHeader
        title="Task Tracking"
        badge={`${tasks.filter((t) => t.status === 'Done').length}/${tasks.length} Done`}
        actions={
          <>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  viewMode === 'table' ? 'brand-soft-bg brand-text' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="h-3.5 w-3.5" /> Bảng
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  viewMode === 'kanban' ? 'brand-soft-bg brand-text' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <KanbanSquare className="h-3.5 w-3.5" /> Kanban
              </button>
            </div>
            <button
              type="button"
              onClick={() => exportTasksCsv(tasks, config.code)}
              className={secondaryBtnCls}
            >
              <Download className="h-4 w-4" /> Xuất CSV
            </button>
            {!perms.canContribute && <Badge tone="slate">Chỉ xem</Badge>}
            {perms.canContribute && (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className={secondaryBtnCls}
                >
                  <Upload className="h-4 w-4" /> Nhập CSV
                </button>
                <button type="button" onClick={() => openAdd()} className={primaryBtnCls}>
                  <Plus className="h-4 w-4" />
                  Thêm Task
                </button>
              </>
            )}
          </>
        }
      />

      {/* Filter Bar */}
      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className={`${inputCls} pl-9`}
            placeholder="Tìm tên task, người phụ trách..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className={inputCls} value={sectionFilter} onChange={(e) => setSectionFilter(e.target.value)}>
          <option value="ALL">Mọi phân ban</option>
          <option value="__SECTION_ALL__">All (Tất cả phân ban)</option>
          {customSections.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select className={inputCls} value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="ALL">Mọi mức ưu tiên</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
        <select className={inputCls} value={picFilter} onChange={(e) => setPicFilter(e.target.value)}>
          <option value="ALL">Mọi P.I.C</option>
          <option value="__TEAM_ALL__">All (Tất cả mọi người)</option>
          {allPics.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <select className={inputCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">Mọi Status</option>
            {STATUS_LIST.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
        <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={onlyLate}
            onChange={(e) => setOnlyLate(e.target.checked)}
            className="h-4 w-4 accent-rose-600"
          />
          Chỉ task trễ hạn
        </label>
        <span>Hiển thị {filtered.length} / {tasks.length} task</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-6 w-6" />}
          title="Chưa có task nào phù hợp"
          description="Thử xóa bộ lọc hoặc tạo đầu việc mới cho team."
          action={
            <button type="button" onClick={() => openAdd()} className={primaryBtnCls}>
              <Plus className="h-4 w-4" /> Thêm Task mới
            </button>
          }
        />
      ) : viewMode === 'table' ? (
        <>
          {/* Mobile stacked Task Cards (Note #1) */}
          <div className="space-y-3 md:hidden">
            {filtered.map((t) => {
              const meta = getDeadlineMeta(t.deadlineFinal, t.status === 'Done');
              return (
                <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={priorityTone(t.priority)}>{t.priority}</Badge>
                      {isAllSection(t.section) ? (
                        <Badge tone="sky">All · Cả ban</Badge>
                      ) : (
                        <Badge tone="slate">{t.section}</Badge>
                      )}
                      {t.sourceContentId && <Badge tone="sky">Content</Badge>}
                      <Badge tone={deadlineTone(meta.tone)}>{meta.label}</Badge>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {perms.canGiveFeedback && t.status !== 'Done' && (
                        <button
                          type="button"
                          onClick={() => remindTaskNow(t)}
                          title="Nhắc hạn P.I.C"
                          className="rounded-lg p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 cursor-pointer"
                        >
                          <Bell className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canEditTask(t) && (
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {perms.canDeleteRecords && (
                        <button
                          type="button"
                          onClick={() => deleteTask(t.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{t.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                      <span>P.I.C:</span>
                      {renderPicDisplay(t.pic)}
                      {t.reviewer ? <span>• Duyệt: {t.reviewer}</span> : null}
                    </p>
                    {t.feedbackNote && (
                      <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                        FB: {t.feedbackNote}
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      disabled={!perms.canGiveFeedback}
                      value={t.feedbackStatus}
                      onChange={(e) =>
                        updateInline(t.id, { feedbackStatus: e.target.value as FeedbackStatus })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 disabled:bg-slate-50 disabled:text-slate-400"
                    >
                      {FEEDBACK_LIST.map((fb) => (
                        <option key={fb} value={fb}>{fb}</option>
                      ))}
                    </select>
                    <select
                      disabled={!canChangeTaskStatus(t)}
                      title={!canChangeTaskStatus(t) ? 'Chỉ P.I.C của task (hoặc Leader) mới được đổi trạng thái' : undefined}
                      value={t.status}
                      onChange={(e) =>
                        updateInline(t.id, { status: e.target.value as TaskStatus })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 disabled:bg-slate-50 disabled:text-slate-400"
                    >
                      {STATUS_LIST.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>
                  {t.outputLink && (
                    <a
                      href={safeUrl(t.outputLink)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold brand-text hover:underline"
                    >
                      Mở link Output <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop/Tablet full table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
            <table className="w-full min-w-[940px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3.5 py-3">Phân ban</th>
                <th className="px-3.5 py-3">Priority</th>
                <th className="px-3.5 py-3">Tên Task</th>
                <th className="px-3.5 py-3">P.I.C</th>
                <th className="px-3.5 py-3">Deadline</th>
                <th className="px-3.5 py-3">Time to DL</th>
                <th className="px-3.5 py-3">Feedback</th>
                <th className="px-3.5 py-3">Status</th>
                <th className="px-3.5 py-3">Link</th>
                <th className="px-3.5 py-3 text-right">Sửa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((t) => {
                const meta = getDeadlineMeta(t.deadlineFinal, t.status === 'Done');
                return (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-3.5 py-3 text-xs font-semibold text-slate-600 whitespace-nowrap">
                      {isAllSection(t.section) ? (
                        <Badge tone="sky">All · Cả ban</Badge>
                      ) : (
                        t.section
                      )}
                    </td>
                    <td className="px-3.5 py-3">
                      <Badge tone={priorityTone(t.priority)}>{t.priority}</Badge>
                    </td>
                    <td className="px-2.5 py-3 max-w-[220px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-slate-900">{t.name}</p>
                        {t.sourceContentId && (
                          <Badge tone="sky" className="text-[10px] px-1.5 py-0">
                            Content
                          </Badge>
                        )}
                      </div>
                      {t.feedbackNote && (
                        <p className="mt-0.5 truncate text-[11px] text-amber-700">
                          FB: {t.feedbackNote}
                        </p>
                      )}
                    </td>
                    <td className="px-3.5 py-3 text-xs font-medium text-slate-700 min-w-[140px] max-w-[240px]">
                      {renderPicDisplay(t.pic)}
                    </td>
                    <td className="px-3.5 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatShortDate(t.deadlineFinal)}
                    </td>
                    <td className="px-3.5 py-3">
                      <Badge tone={deadlineTone(meta.tone)}>{meta.label}</Badge>
                    </td>
                    <td className="px-3.5 py-3">
                      <select
                        disabled={!perms.canGiveFeedback}
                        title={!perms.canGiveFeedback ? 'Chỉ Leader / Vice-Leader được cập nhật Feedback' : undefined}
                        value={t.feedbackStatus}
                        onChange={(e) =>
                          updateInline(t.id, { feedbackStatus: e.target.value as FeedbackStatus })
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                      >
                        {FEEDBACK_LIST.map((fb) => (
                          <option key={fb} value={fb}>{fb}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3.5 py-3">
                      <select
                        disabled={!canChangeTaskStatus(t)}
                        title={!canChangeTaskStatus(t) ? 'Chỉ P.I.C của task (hoặc Leader) mới được đổi trạng thái' : undefined}
                        value={t.status}
                        onChange={(e) =>
                          updateInline(t.id, { status: e.target.value as TaskStatus })
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-800 cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                      >
                        {STATUS_LIST.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3.5 py-3">
                      {t.outputLink ? (
                        <a
                          href={safeUrl(t.outputLink)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold brand-text hover:underline"
                        >
                          Output <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-3.5 py-3 text-right whitespace-nowrap">
                      {perms.canGiveFeedback && t.status !== 'Done' && (
                        <button
                          type="button"
                          onClick={() => remindTaskNow(t)}
                          title="Gửi nhắc hạn tới P.I.C"
                          className="mr-1 rounded-lg p-1.5 text-amber-600 hover:bg-amber-50 cursor-pointer"
                        >
                          <Bell className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canEditTask(t) && (
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {perms.canDeleteRecords && (
                        <button
                          type="button"
                          onClick={() => deleteTask(t.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3">
          {STATUS_LIST.map((colStatus) => {
            const colTasks = filtered.filter((t) => t.status === colStatus);
            return (
              <div
                key={colStatus}
                className="flex w-[82vw] max-w-[300px] shrink-0 snap-start flex-col rounded-2xl border border-slate-200 bg-slate-100/70 p-3 sm:w-72"
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <Badge tone={statusTone(colStatus)}>{colStatus}</Badge>
                    <span className="text-xs font-bold text-slate-500">{colTasks.length}</span>
                  </div>
                  {perms.canContribute && (
                    <button
                      type="button"
                      onClick={() => openAdd(colStatus)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer"
                      title={`Thêm task vào cột ${colStatus}`}
                      aria-label={`Thêm task vào cột ${colStatus}`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {colTasks.map((t) => {
                    const meta = getDeadlineMeta(t.deadlineFinal, t.status === 'Done');
                    return (
                      <div
                        key={t.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <Badge tone={priorityTone(t.priority)}>{t.priority}</Badge>
                            {t.sourceContentId && (
                              <Badge tone="sky" className="text-[10px] px-1.5 py-0">
                                Content
                              </Badge>
                            )}
                          </div>
                          {isAllSection(t.section) ? (
                            <Badge tone="sky" className="text-[10px] px-1.5 py-0">
                              All · Cả ban
                            </Badge>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-400">{t.section}</span>
                          )}
                        </div>
                        {canEditTask(t) ? (
                          <button
                            type="button"
                            onClick={() => openEdit(t)}
                            className="block text-left text-sm font-bold text-slate-900 hover:brand-text cursor-pointer"
                          >
                            {t.name}
                          </button>
                        ) : (
                          <p className="text-left text-sm font-bold text-slate-900">{t.name}</p>
                        )}
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <div className="min-w-0 flex-1">{renderPicDisplay(t.pic, true)}</div>
                          <Badge tone={deadlineTone(meta.tone)} className="text-[10px] px-2 py-0 shrink-0">
                            {meta.label}
                          </Badge>
                        </div>
                        <select
                          disabled={!canChangeTaskStatus(t)}
                          title={!canChangeTaskStatus(t) ? 'Chỉ P.I.C của task (hoặc Leader) mới được đổi trạng thái' : undefined}
                          value={t.status}
                          onChange={(e) =>
                            updateInline(t.id, { status: e.target.value as TaskStatus })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {STATUS_LIST.map((st) => (
                            <option key={st} value={st}>Chuyển → {st}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing.id ? 'Chỉnh sửa Task' : 'Thêm Task mới'}
        size="lg"
      >
        <form onSubmit={saveTask} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className={labelCls}>Tên Task *</label>
              <input
                required
                disabled={isEditingExistingAsMember}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Mức ưu tiên</label>
              <select
                disabled={isEditingExistingAsMember}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
                value={editing.priority}
                onChange={(e) => setEditing({ ...editing, priority: e.target.value as TaskPriority })}
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Phân ban</label>
              <select
                disabled={isEditingExistingAsMember}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
                value={editing.section}
                onChange={(e) => {
                  const nextSection = e.target.value;
                  setEditing((cur) => ({
                    ...cur,
                    section: nextSection,
                    pic:
                      isAllSection(nextSection) && !cur.pic.trim()
                        ? ALL_MEMBERS_PIC
                        : cur.pic,
                  }));
                }}
              >
                <option value={ALL_SECTIONS_VALUE}>All (Tất cả phân ban)</option>
                {customSections.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>
                Status
                {!canEditCurrentModalStatus && (
                  <span className="ml-1 font-normal text-amber-600">(Chỉ P.I.C / Leader)</span>
                )}
              </label>
              <select
                disabled={!canEditCurrentModalStatus}
                title={!canEditCurrentModalStatus ? 'Chỉ P.I.C của task (hoặc Leader) mới được đổi trạng thái' : undefined}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-400`}
                value={editing.status}
                onChange={(e) => setEditing({ ...editing, status: e.target.value as TaskStatus })}
              >
                {STATUS_LIST.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Trạng thái Feedback</label>
              <select
                disabled={!perms.canGiveFeedback}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-400`}
                value={editing.feedbackStatus}
                onChange={(e) =>
                  setEditing({ ...editing, feedbackStatus: e.target.value as FeedbackStatus })
                }
              >
                {FEEDBACK_LIST.map((fb) => (
                  <option key={fb} value={fb}>{fb}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className={`${labelCls} mb-0`}>
                P.I.C (Người phụ trách — chọn 1, nhiều người, hoặc All)
              </label>
              {!isEditingExistingAsMember && editing.pic.trim() && (
                <button
                  type="button"
                  onClick={() => setEditing({ ...editing, pic: '' })}
                  className="text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  Xóa chọn
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <button
                type="button"
                disabled={isEditingExistingAsMember}
                onClick={() => setEditing((cur) => ({ ...cur, pic: ALL_MEMBERS_PIC }))}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                  isAllMembersPic(editing.pic)
                    ? 'border-violet-600 bg-violet-600 text-white'
                    : 'border-violet-200 bg-white text-violet-700 hover:bg-violet-50'
                }`}
              >
                {isAllMembersPic(editing.pic) ? '✓ All (Cả team)' : 'All (Cả team)'}
              </button>
              {assignableMembers.map((m) => {
                const isSelected =
                  !isAllMembersPic(editing.pic) &&
                  selectedModalPics.some(
                    (n) => n.toLowerCase() === m.fullName.trim().toLowerCase()
                  );
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isEditingExistingAsMember}
                    onClick={() => toggleModalPicMember(m.fullName)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                      isSelected
                        ? 'brand-bg border-transparent text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {m.fullName}
                  </button>
                );
              })}
            </div>
            <input
              list="member-pic-list"
              disabled={isEditingExistingAsMember}
              className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
              placeholder="Hoặc gõ tên ngăn cách bằng dấu phẩy (VD: Minh Dũng, Ngọc Tuyền) hoặc All"
              value={editing.pic}
              onChange={(e) => setEditing({ ...editing, pic: e.target.value })}
            />
            {isAllMembersPic(editing.pic) ? (
              <p className="text-[11px] font-medium text-violet-700">
                Thông báo &amp; email sẽ gửi tới tất cả {allMembersEmailCount} thành viên có email.
              </p>
            ) : selectedModalPics.length > 0 ? (
              <p className="text-[11px] font-medium text-slate-500">
                Đã chọn <strong className="text-slate-700">{selectedModalPics.length}</strong> người ·{' '}
                <strong className="text-slate-700">{modalResolvedRecipients.totalCount}</strong> email sẽ nhận thông báo.
              </p>
            ) : null}
            <datalist id="member-pic-list">
              <option value={ALL_MEMBERS_PIC}>All (Tất cả mọi người)</option>
              {assignableMembers.map((m) => (
                <option key={m.id} value={m.fullName} />
              ))}
            </datalist>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Ngày bắt đầu</label>
              <input
                type="date"
                disabled={isEditingExistingAsMember}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
                value={editing.dateStart}
                onChange={(e) => setEditing({ ...editing, dateStart: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Deadline Final</label>
              <input
                type="date"
                disabled={isEditingExistingAsMember}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
                value={editing.deadlineFinal}
                onChange={(e) => setEditing({ ...editing, deadlineFinal: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Mô tả công việc</label>
            <textarea
              rows={2}
              className={inputCls}
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            />
          </div>

          <div>
            <label className={labelCls}>
              Nội dung Feedback (Leader / Vice-Leader)
              {!perms.canGiveFeedback && ' — Chỉ xem'}
            </label>
            <textarea
              disabled={!perms.canGiveFeedback}
              rows={2}
              className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-400`}
              value={editing.feedbackNote}
              onChange={(e) => setEditing({ ...editing, feedbackNote: e.target.value })}
            />
          </div>

          <div>
            <label className={labelCls}>Người duyệt</label>
            <select
              disabled={isEditingExistingAsMember}
              className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
              value={editing.reviewer || ''}
              onChange={(e) => setEditing({ ...editing, reviewer: e.target.value })}
            >
              <option value="">Tất cả Lead / Vice</option>
              {coreReviewers.map((r) => (
                <option key={r.id} value={r.fullName}>
                  {r.fullName} ({r.role}{r.email ? ` · ${r.email}` : ''})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Link Ref</label>
              <input
                className={inputCls}
                placeholder="https://..."
                value={editing.refLink}
                onChange={(e) => setEditing({ ...editing, refLink: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Link Output</label>
              <input
                className={inputCls}
                placeholder="https://..."
                value={editing.outputLink}
                onChange={(e) => setEditing({ ...editing, outputLink: e.target.value })}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const fname = buildStandardFileName(config.code, editing.name || 'Ten-file');
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(fname).catch(() => undefined);
                  }
                  notify(`Đã copy: ${fname}`);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" /> Copy tên file Drive
              </button>
              {editing.deadlineFinal && (
                <a
                  href={buildGoogleCalendarUrl({
                    title: `[${config.code}] DL Task: ${editing.name || 'Task'}`,
                    details: [
                      editing.pic ? `P.I.C: ${editing.pic}` : '',
                      editing.description || '',
                      editing.refLink ? `Ref: ${editing.refLink}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n'),
                    allDayDate: editing.deadlineFinal,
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
        kind="tasks"
        programCode={config.code}
        defaultSection={config.taskSections[0] || 'Core Team'}
        existingContentCount={activeProgram.contentPosts.length}
        onConfirmTasks={(items) => {
          updateActiveProgram((prev) => ({ ...prev, tasks: [...items, ...prev.tasks] }));
          notify(`Đã nhập thành công ${items.length} task từ CSV!`);
        }}
      />
    </div>
  );
};

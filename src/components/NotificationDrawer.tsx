import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  Clock,
  Mail,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModuleKey, NotificationEventType } from '../types/dashboard';
import { buildMailtoHref, formatTimeAgo } from '../lib/notifications';
import { Badge } from './ui/Modal';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: ModuleKey) => void;
}

const EVENT_META: Record<
  NotificationEventType,
  { label: string; tone: 'brand' | 'rose' | 'amber' | 'sky' | 'violet' | 'emerald' }
> = {
  task_assigned: { label: 'Giao task', tone: 'sky' },
  task_due_soon: { label: 'Sắp hết hạn', tone: 'amber' },
  task_overdue: { label: 'Trễ deadline', tone: 'rose' },
  task_submitted: { label: 'Nộp task / Chờ duyệt', tone: 'violet' },
  task_feedback: { label: 'Feedback mới', tone: 'brand' },
  content_approval: { label: 'Duyệt bài', tone: 'emerald' },
};

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  open,
  onClose,
  onNavigate,
}) => {
  const {
    user,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    runDeadlineScan,
    resendNotificationEmail,
  } = useWorkspace();

  const [filter, setFilter] = useState<'all' | 'unread' | 'mine'>('all');
  const [scanning, setScanning] = useState(false);

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'unread' && n.read) return false;
      if (filter === 'mine' && user) {
        const meName = user.name.toLowerCase();
        const meEmail = user.email.toLowerCase();
        const hitName = n.recipientName.toLowerCase().includes(meName) || meName.includes(n.recipientName.toLowerCase());
        const hitEmail = Boolean(meEmail && (n.recipientEmail.toLowerCase() === meEmail || n.ccEmails.some((c) => c.toLowerCase() === meEmail)));
        return hitName || hitEmail;
      }
      return true;
    });
  }, [filter, notifications, user]);

  if (!open) return null;

  const handleScan = async () => {
    setScanning(true);
    await runDeadlineScan(true);
    setScanning(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="brand-soft-bg brand-text flex h-9 w-9 items-center justify-center rounded-xl">
              <Bell className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Trung tâm thông báo
              </h2>
              <p className="text-xs text-slate-500">
                {unreadCount > 0 ? `${unreadCount} chưa đọc` : 'Đã đọc hết'} • Tổng {notifications.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Đóng thông báo"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filter & Actions */}
        <div className="space-y-2.5 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
          <div className="flex gap-1.5">
            {[
              { key: 'all', label: `Tất cả (${notifications.length})` },
              { key: 'unread', label: `Chưa đọc (${unreadCount})` },
              { key: 'mine', label: 'Của tôi' },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key as typeof filter)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                  filter === f.key
                    ? 'brand-bg text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={scanning}
              onClick={() => void handleScan()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${scanning ? 'animate-spin' : ''}`} />
              Quét hạn hôm nay
            </button>
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <CheckCheck className="h-3 w-3" /> Đọc hết
            </button>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={clearNotifications}
                className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" /> Xóa hết
              </button>
            )}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-sm text-slate-400">
              <Bell className="mb-2 h-8 w-8 opacity-40" />
              <p className="font-semibold text-slate-600">Chưa có thông báo nào</p>
              <p className="mt-1 max-w-[260px] text-xs">
                Bấm &quot;Quét hạn hôm nay&quot; hoặc giao/nộp task để hệ thống tự gửi thông báo &amp; email.
              </p>
            </div>
          ) : (
            filtered.map((n) => {
              const meta = EVENT_META[n.type] || EVENT_META.task_assigned;
              const mailHref = n.recipientEmail
                ? buildMailtoHref({
                    to: n.recipientEmail,
                    cc: n.ccEmails,
                    subject: n.emailSubject,
                    body: n.emailBody,
                  })
                : '';

              return (
                <div
                  key={n.id}
                  onClick={() => !n.read && markNotificationRead(n.id)}
                  className={`rounded-2xl border p-3.5 transition ${
                    n.read
                      ? 'border-slate-200 bg-white'
                      : 'border-[var(--brand-soft-border)] brand-soft-bg'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={meta.tone} className="text-[10px] py-0 px-2">
                        {n.type === 'task_overdue' && <AlertTriangle className="h-2.5 w-2.5" />}
                        {n.type === 'task_due_soon' && <Clock className="h-2.5 w-2.5" />}
                        {meta.label}
                      </Badge>
                      {!n.read && (
                        <span className="h-2 w-2 rounded-full brand-bg" title="Chưa đọc" />
                      )}
                    </div>
                    <span className="shrink-0 text-[10px] font-medium text-slate-400">
                      {formatTimeAgo(n.createdAt)}
                    </span>
                  </div>

                  <h4 className="mt-1.5 text-sm font-bold text-slate-900">{n.title}</h4>
                  <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>

                  <div className="mt-2 space-y-1 rounded-xl bg-white/80 p-2 text-[11px] border border-slate-100">
                    <div>
                      <span className="font-semibold text-slate-500">Người nhận: </span>
                      <span className="font-bold text-slate-800">{n.recipientName}</span>
                      {n.recipientEmail && (
                        <span className="ml-1 text-slate-500">({n.recipientEmail})</span>
                      )}
                    </div>
                    {n.ccEmails.length > 0 && (
                      <div className="text-amber-700 font-medium">
                        CC dự phòng: {n.ccEmails.join(', ')}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`inline-flex shrink-0 whitespace-nowrap items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          n.emailStatus === 'sent'
                            ? 'bg-emerald-50 text-emerald-700'
                            : n.emailStatus === 'failed'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {n.emailStatus === 'sent'
                          ? 'Đã gửi Email ✓'
                          : n.emailStatus === 'failed'
                          ? 'Lỗi gửi Email'
                          : n.emailStatus === 'skipped'
                          ? 'Bỏ qua Email'
                          : 'Chờ gửi / Mở Mail'}
                      </span>
                      {n.emailNote && (
                        <span className="truncate text-[10px] text-slate-400">{n.emailNote}</span>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {mailHref && (
                      <a
                        href={mailHref}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-700"
                      >
                        <Mail className="h-3 w-3" /> Mở Mail
                      </a>
                    )}
                    {n.recipientEmail && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void resendNotificationEmail(n.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Send className="h-3 w-3" /> Gửi lại API
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        markNotificationRead(n.id);
                        onNavigate(n.targetTab);
                        onClose();
                      }}
                      className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold brand-text hover:underline cursor-pointer"
                    >
                      Đi tới <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

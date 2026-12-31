import {
  AuthUser,
  DEFAULT_NOTIFICATION_SETTINGS,
  Member,
  NotificationEmailStatus,
  NotificationItem,
  NotificationSettings,
  ProgramConfig,
  ProgramData,
} from '../types/dashboard';
import { formatShortDate, getDeadlineMeta, toLocalDateString, uid } from './utils';
import { buildMeetingEmailContent, getMeetingRecipients, getNextMeetingOccurrence } from './meetings';

export function getNotificationSettings(config: ProgramConfig): NotificationSettings {
  return {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(config.notificationSettings || {}),
  };
}

export function getNotificationUserKey(user: AuthUser | null): string {
  if (!user) return '';
  return user.email.trim().toLowerCase() || user.id;
}

export function isNotificationForUser(item: NotificationItem, user: AuthUser | null): boolean {
  if (!user) return false;
  const userEmail = user.email.trim().toLowerCase();
  const recipientEmails = [item.recipientEmail, ...(item.ccEmails || [])]
    .map((e) => (e || '').trim().toLowerCase())
    .filter((e) => e.includes('@'));

  // Exact email match takes strict priority (prevents leaking between similar names)
  if (recipientEmails.length > 0) {
    return Boolean(userEmail && recipientEmails.includes(userEmail));
  }

  // Fallback ONLY when notification has no recipient emails: exact normalized name match
  const userName = user.name.trim().toLowerCase();
  const recipName = (item.recipientName || '').trim().toLowerCase();
  return Boolean(userName && recipName && userName === recipName);
}

export function isNotificationReadByUser(item: NotificationItem, user: AuthUser | null): boolean {
  const key = getNotificationUserKey(user);
  if (Array.isArray(item.readBy)) {
    return Boolean(key && item.readBy.includes(key));
  }
  return Boolean(item.read);
}

export function isNotificationDismissedByUser(
  item: NotificationItem,
  user: AuthUser | null
): boolean {
  const key = getNotificationUserKey(user);
  if (!key || !Array.isArray(item.dismissedBy)) return false;
  return item.dismissedBy.includes(key);
}

export function findMemberByName(members: Member[], name: string): Member | undefined {
  const q = name.trim().toLowerCase();
  if (!q) return undefined;
  return members.find(
    (m) =>
      m.fullName.trim().toLowerCase() === q ||
      (m.nickname && m.nickname.trim().toLowerCase() === q) ||
      (m.email && m.email.trim().toLowerCase() === q)
  );
}

export const ALL_MEMBERS_PIC = 'All';

export function isAllMembersPic(pic: string | undefined | null): boolean {
  const q = (pic || '').trim().toLowerCase();
  return (
    q === 'all' ||
    q === 'all team' ||
    q === 'tất cả' ||
    q === 'tat ca' ||
    q === 'cả team' ||
    q === 'ca team'
  );
}

export interface ResolvedPicRecipients {
  isAll: boolean;
  displayName: string;
  recipientEmail: string;
  ccEmails: string[];
  totalCount: number;
  backupEmail: string;
}

export function resolvePicRecipients(
  pic: string,
  members: Member[],
  extraMembers: Member[] = [],
  includeBackupCc = false
): ResolvedPicRecipients {
  if (isAllMembersPic(pic)) {
    const seen = new Set<string>();
    const emails: string[] = [];
    for (const m of [...members, ...extraMembers]) {
      const primary = (m.email || '').trim();
      const backup = (m.backupEmail || '').trim();
      const chosen = primary.includes('@') ? primary : backup.includes('@') ? backup : '';
      const key = chosen.toLowerCase();
      if (!chosen || seen.has(key)) continue;
      seen.add(key);
      emails.push(chosen);
    }
    return {
      isAll: true,
      displayName: 'All (Cả team)',
      recipientEmail: emails[0] || '',
      ccEmails: emails.slice(1),
      totalCount: emails.length,
      backupEmail: '',
    };
  }

  const member = findMemberByName(members, pic) || findMemberByName(extraMembers, pic);
  const { primary, backup } = collectRecipientEmails(member);
  const recipientEmail = primary || backup;
  const ccEmails =
    includeBackupCc && backup && backup.includes('@') && backup !== recipientEmail
      ? [backup]
      : [];
  return {
    isAll: false,
    displayName: pic.trim() || 'Thành viên',
    recipientEmail,
    ccEmails,
    totalCount: recipientEmail ? 1 : 0,
    backupEmail: backup,
  };
}

export function isUserMatchingPic(
  user: AuthUser | null,
  members: Member[],
  pic: string
): boolean {
  if (!user) return false;
  const cleanPic = (pic || '').trim();
  if (!cleanPic) return false;
  if (isAllMembersPic(cleanPic)) return true;
  const userEmail = user.email.trim().toLowerCase();
  const matchedMember = findMemberByName(members, cleanPic);
  if (matchedMember?.email && userEmail) {
    return matchedMember.email.trim().toLowerCase() === userEmail;
  }
  const userName = user.name.trim().toLowerCase();
  return Boolean(userName && cleanPic.toLowerCase() === userName);
}

export function getCoreReviewers(members: Member[]): Member[] {
  return members.filter((m) => m.role === 'Leader' || m.role === 'Vice-Leader');
}

export function collectRecipientEmails(member: Member | undefined): {
  primary: string;
  backup: string;
} {
  return {
    primary: member?.email?.trim() || '',
    backup: member?.backupEmail?.trim() || '',
  };
}

export function buildMailtoHref(params: {
  to: string;
  cc?: string[];
  subject: string;
  body: string;
}): string {
  const query = new URLSearchParams();
  if (params.cc && params.cc.length > 0) query.set('cc', params.cc.join(','));
  if (params.subject) query.set('subject', params.subject);
  if (params.body) query.set('body', params.body);
  const qs = query.toString().replace(/\+/g, '%20');
  return `mailto:${encodeURIComponent(params.to)}${qs ? `?${qs}` : ''}`;
}

export function buildNotificationEmailHtml(
  title: string,
  message: string,
  emailBody: string,
  config: ProgramConfig
): string {
  const escapedBody = emailBody
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');

  return `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;background:#ffffff">
    <div style="background:${config.primaryColor || '#D92D20'};padding:18px 22px;color:#ffffff">
      <div style="font-size:11px;font-weight:700;letter-spacing:.08em;opacity:.85">${config.code} · TTKT HUB</div>
      <div style="font-size:18px;font-weight:800;margin-top:4px">${title}</div>
    </div>
    <div style="padding:20px 22px;color:#1e293b;font-size:14px;line-height:1.6">
      <p style="margin:0 0 12px;font-weight:600">${message}</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:13px;color:#334155">
        ${escapedBody}
      </div>
      <p style="margin:18px 0 0;font-size:12px;color:#64748b">
        ${config.name} — ${config.orgName}
      </p>
    </div>
  </div>`;
}

export async function dispatchNotificationEmail(
  item: Pick<
    NotificationItem,
    'title' | 'message' | 'recipientEmail' | 'ccEmails' | 'emailSubject' | 'emailBody'
  >,
  config: ProgramConfig
): Promise<{ emailStatus: NotificationEmailStatus; emailNote: string }> {
  const settings = getNotificationSettings(config);
  const to = item.recipientEmail.trim();

  if (!to || !to.includes('@')) {
    return {
      emailStatus: 'skipped',
      emailNote: 'Chưa có email',
    };
  }

  if (!settings.autoEmailEnabled || settings.emailProvider === 'mailto_only') {
    return {
      emailStatus: 'queued_local',
      emailNote: 'Chưa bật gửi tự động',
    };
  }

  const html = buildNotificationEmailHtml(item.title, item.message, item.emailBody, config);

  if (settings.emailProvider === 'vercel_resend') {
    try {
      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to,
          cc: item.ccEmails.filter((e) => e && e.includes('@')),
          subject: item.emailSubject,
          html,
          text: item.emailBody,
          senderName: settings.senderName || 'TTKT Hub',
        }),
      });
      if (!res.ok) {
        return {
          emailStatus: 'queued_local',
          emailNote: 'Chạy Local',
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        fallback?: boolean;
        error?: string;
      };
      if (data.ok) {
        return {
          emailStatus: 'sent',
          emailNote:
            item.ccEmails.length > 0
              ? `Đã gửi: ${to} (+${item.ccEmails.length} CC)`
              : `Đã gửi: ${to}`,
        };
      }
      if (data.fallback) {
        return {
          emailStatus: 'queued_local',
          emailNote: data.error || 'Chưa cấu hình Email trên Vercel',
        };
      }
      return { emailStatus: 'failed', emailNote: data.error || 'Lỗi gửi Email' };
    } catch {
      return {
        emailStatus: 'queued_local',
        emailNote: 'Dùng nút Mở Mail',
      };
    }
  }

  // Webhook (Google Apps Script Gmail Web App / Make / n8n)
  if (!settings.webhookUrl.trim()) {
    return {
      emailStatus: 'queued_local',
      emailNote: 'Chưa gắn Webhook URL',
    };
  }
  try {
    await fetch(settings.webhookUrl.trim(), {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to,
        cc: item.ccEmails.join(','),
        subject: item.emailSubject,
        text: item.emailBody,
        html,
        senderName: settings.senderName || 'TTKT Hub',
      }),
    });
    return {
      emailStatus: 'sent',
      emailNote: `Đã đẩy yêu cầu gửi email tới ${to} qua Webhook`,
    };
  } catch (err) {
    return {
      emailStatus: 'failed',
      emailNote: err instanceof Error ? err.message : 'Lỗi gọi Webhook gửi email',
    };
  }
}

export function createDeadlineNotifications(
  program: ProgramData,
  actorName: string
): NotificationItem[] {
  const settings = getNotificationSettings(program.config);
  if (!settings.notifyOnDeadline) return [];

  const today = toLocalDateString();
  const existingKeys = new Set(
    (program.notifications || []).map((n) => n.dedupeKey).filter(Boolean)
  );
  const created: NotificationItem[] = [];

  for (const task of program.tasks) {
    if (task.status === 'Done' || !task.deadlineFinal || !task.pic) continue;
    const meta = getDeadlineMeta(task.deadlineFinal, false);
    if (meta.daysDiff === null) continue;

    const isOverdue = meta.daysDiff < 0;
    const isDueSoon = meta.daysDiff >= 0 && meta.daysDiff <= settings.remindDaysBefore;
    if (!isOverdue && !isDueSoon) continue;

    const dedupeKey = `dl-${task.id}-${today}`;
    if (existingKeys.has(dedupeKey)) continue;

    const rec = resolvePicRecipients(
      task.pic,
      program.members,
      [],
      isOverdue && settings.ccBackupOnOverdue
    );
    const ccEmails = rec.ccEmails;

    const label = isOverdue ? 'Trễ deadline' : 'Sắp hết hạn';
    const title = isOverdue
      ? `[${program.config.code}] Trễ hạn: ${task.name}`
      : `[${program.config.code}] Sắp hết hạn: ${task.name}`;
    const message = `${rec.displayName} • ${meta.label} (Hạn: ${formatShortDate(task.deadlineFinal)})`;
    const emailBody = [
      rec.isAll ? 'Xin chào cả team,' : `Xin chào ${task.pic},`,
      ``,
      `Task "${task.name}" (${task.section}) hiện đang ở trạng thái: ${task.status}.`,
      `Tình trạng hạn: ${meta.label} (Deadline Final: ${formatShortDate(task.deadlineFinal)}).`,
      task.reviewer ? `Người duyệt (In-charge): ${task.reviewer}.` : '',
      !rec.isAll && isOverdue && ccEmails.length > 0
        ? `Lưu ý: Hệ thống đã CC liên lạc dự phòng (${ccEmails.join(', ')}) do task đã quá hạn.`
        : '',
      ``,
      `Vui lòng cập nhật tiến độ hoặc phản hồi sớm cho Core Team nhé!`,
    ]
      .filter(Boolean)
      .join('\n');

    created.push({
      id: uid('ntf'),
      type: isOverdue ? 'task_overdue' : 'task_due_soon',
      title,
      message,
      recipientName: rec.displayName,
      recipientEmail: rec.recipientEmail,
      ccEmails,
      actorName,
      relatedId: task.id,
      targetTab: 'tasks',
      createdAt: new Date().toISOString(),
      read: false,
      emailStatus: 'queued_local',
      emailNote:
        !rec.isAll && isOverdue && rec.backupEmail
          ? `Đã sẵn sàng CC dự phòng (${rec.backupEmail}) • ${label}`
          : rec.isAll
          ? `${label} · Gửi cả team (${rec.totalCount} email)`
          : label,
      emailSubject: title,
      emailBody,
      dedupeKey,
    });
  }

  // Upcoming weekly meetings auto-reminders
  for (const mtg of program.weeklyMeetings || []) {
    if (!mtg.active) continue;
    const occ = getNextMeetingOccurrence(mtg);
    const remindHrs = Math.max(1, mtg.remindBeforeHours || 2);
    if (occ.hoursUntil <= 0 || occ.hoursUntil > remindHrs) continue;

    const dedupeKey = `mtg-${mtg.id}-${occ.dateStr}`;
    if (existingKeys.has(dedupeKey)) continue;

    const rec = getMeetingRecipients(mtg, program.members);
    if (rec.names.length === 0) continue;

    const { subject, body } = buildMeetingEmailContent(mtg, program.config.code, 'reminder');
    created.push({
      id: uid('ntf'),
      type: 'meeting_reminder',
      title: subject,
      message: `${mtg.title} • ${occ.countdownLabel}${mtg.location ? ` · ${mtg.location}` : ''}`,
      recipientName: rec.names.length > 2 ? `${rec.names.slice(0, 2).join(', ')} (+${rec.names.length - 2})` : rec.names.join(', '),
      recipientEmail: rec.primaryEmail,
      ccEmails: rec.ccEmails,
      actorName,
      relatedId: mtg.id,
      targetTab: 'schedule',
      createdAt: new Date().toISOString(),
      read: false,
      emailStatus: 'queued_local',
      emailNote: `Nhắc trước ${remindHrs} giờ`,
      emailSubject: subject,
      emailBody: body,
      dedupeKey,
    });
  }

  return created;
}

export function formatTimeAgo(iso: string): string {
  const dt = new Date(iso).getTime();
  if (Number.isNaN(dt)) return '';
  const diffSec = Math.max(0, Math.round((Date.now() - dt) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} ngày trước`;
}

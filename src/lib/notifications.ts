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

export function isViewerMember(member: Pick<Member, 'role'> | undefined | null): boolean {
  if (!member) return false;
  const r = String(member.role || '').trim().toLowerCase();
  return r === 'support' || r === 'viewer';
}

export function isNotificationForUser(item: NotificationItem, user: AuthUser | null): boolean {
  if (!user || user.role === 'Viewer') return false;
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
export const ALL_SECTIONS_VALUE = 'All';

const ALL_MEMBER_ALIASES = new Set([
  'all',
  'all team',
  'tất cả',
  'tat ca',
  'cả team',
  'ca team',
]);

export function isAllSection(section: string | undefined | null): boolean {
  const q = (section || '').trim().toLowerCase();
  return q === 'all' || q === 'tất cả' || q === 'tat ca' || q === 'cả ban' || q === 'ca ban';
}

export function parsePicNames(pic: string | undefined | null): string[] {
  const raw = (pic || '').trim();
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;\n]+/)) {
    const trimmed = part.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function isAllMembersPic(pic: string | undefined | null): boolean {
  const raw = (pic || '').trim().toLowerCase();
  if (!raw) return false;
  if (ALL_MEMBER_ALIASES.has(raw)) return true;
  return parsePicNames(pic).some((token) => ALL_MEMBER_ALIASES.has(token.toLowerCase()));
}

export function formatPicNames(names: string[]): string {
  const cleaned = parsePicNames(names.join(', '));
  if (cleaned.some((n) => ALL_MEMBER_ALIASES.has(n.toLowerCase()))) return ALL_MEMBERS_PIC;
  return cleaned.join(', ');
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
      if (isViewerMember(m)) continue;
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

  const names = parsePicNames(pic);
  const seenPrimary = new Set<string>();
  const primaryEmails: string[] = [];
  const backupCandidates: string[] = [];

  for (const name of names) {
    const member = findMemberByName(members, name) || findMemberByName(extraMembers, name);
    if (isViewerMember(member)) continue;
    const { primary, backup } = collectRecipientEmails(member);
    const chosen = primary.includes('@') ? primary : backup.includes('@') ? backup : '';
    if (chosen) {
      const key = chosen.toLowerCase();
      if (!seenPrimary.has(key)) {
        seenPrimary.add(key);
        primaryEmails.push(chosen);
      }
    }
    if (includeBackupCc && backup && backup.includes('@')) {
      backupCandidates.push(backup);
    }
  }

  const backupCc: string[] = [];
  const seenCc = new Set<string>(seenPrimary);
  for (const b of backupCandidates) {
    const key = b.toLowerCase();
    if (seenCc.has(key)) continue;
    seenCc.add(key);
    backupCc.push(b);
  }

  return {
    isAll: false,
    displayName: names.join(', ') || 'Thành viên',
    recipientEmail: primaryEmails[0] || '',
    ccEmails: [...primaryEmails.slice(1), ...backupCc],
    totalCount: primaryEmails.length,
    backupEmail: backupCc[0] || '',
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
  const userName = user.name.trim().toLowerCase();
  for (const token of parsePicNames(cleanPic)) {
    const matchedMember = findMemberByName(members, token);
    if (matchedMember?.email && userEmail) {
      if (matchedMember.email.trim().toLowerCase() === userEmail) return true;
      continue;
    }
    if (userName && token.toLowerCase() === userName) return true;
  }
  return false;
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

const APP_URL = 'https://fyu-ttkt-hub-dashboard.vercel.app';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildNotificationEmailHtml(
  title: string,
  message: string,
  emailBody: string,
  config: ProgramConfig
): string {
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(config.primaryColor || '')
    ? config.primaryColor
    : '#1D4ED8';
  const escapedBody = escapeHtml(emailBody).replace(/\n/g, '<br/>');

  return `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;background:#ffffff">
    <div style="background:${safeColor};padding:18px 22px;color:#ffffff">
      <div style="font-size:11px;font-weight:700;letter-spacing:.08em;opacity:.88">${escapeHtml(config.code)} · TTKT HUB</div>
      <div style="font-size:18px;font-weight:800;margin-top:4px">${escapeHtml(title)}</div>
    </div>
    <div style="padding:20px 22px;color:#1e293b;font-size:14px;line-height:1.6">
      <p style="margin:0 0 12px;font-weight:600">${escapeHtml(message)}</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:13px;color:#334155">
        ${escapedBody}
      </div>
      <div style="margin:18px 0 8px">
        <a href="${APP_URL}" style="display:inline-block;background:${safeColor};color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:10px 18px;border-radius:8px">Mở TTKT Hub</a>
      </div>
      <p style="margin:14px 0 0;font-size:12px;color:#64748b">
        ${escapeHtml(config.name)} — ${escapeHtml(config.orgName)}
      </p>
      <p style="margin:6px 0 0;font-size:11px;color:#94a3b8">
        Mẹo: Thêm địa chỉ gửi vào Danh bạ hoặc đánh dấu Quan trọng (★) để không bỏ lỡ thông báo deadline.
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
          priority: 'high',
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
    const effectivePic =
      task.pic?.trim() || (isAllSection(task.section) ? ALL_MEMBERS_PIC : '');
    if (task.status === 'Done' || !task.deadlineFinal || !effectivePic) continue;
    const meta = getDeadlineMeta(task.deadlineFinal, false);
    if (meta.daysDiff === null) continue;

    const isOverdue = meta.daysDiff < 0;
    const isDueSoon = meta.daysDiff >= 0 && meta.daysDiff <= settings.remindDaysBefore;
    if (!isOverdue && !isDueSoon) continue;

    const dedupeKey = `dl-${task.id}-${today}`;
    if (existingKeys.has(dedupeKey)) continue;

    const rec = resolvePicRecipients(
      effectivePic,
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

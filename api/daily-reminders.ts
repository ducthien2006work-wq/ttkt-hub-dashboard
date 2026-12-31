// Private Vercel Schedule function — runs daily at 08:00 Asia/Ho_Chi_Minh.
// Scans all Supabase programs with autoEmailEnabled = true and sends Gmail SMTP / Resend
// reminders for due/overdue tasks and today's weekly meetings.
import { handleSchedule } from '@vercel/schedules';
import nodemailer from 'nodemailer';

declare const process: { env: Record<string, string | undefined> };

interface MemberLike {
  id: string;
  fullName: string;
  nickname?: string;
  email?: string;
  backupEmail?: string;
  role?: string;
}

interface TaskLike {
  id: string;
  name: string;
  section?: string;
  pic?: string;
  reviewer?: string;
  deadlineFinal?: string;
  status?: string;
}

interface MeetingLike {
  id: string;
  title: string;
  day: 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';
  startTime: string;
  endTime: string;
  location?: string;
  meetingLink?: string;
  agenda?: string;
  participants: 'ALL' | 'CORE' | 'CUSTOM';
  customMemberIds?: string[];
  active?: boolean;
}

interface NotificationLike {
  id: string;
  type: string;
  title: string;
  message: string;
  recipientName: string;
  recipientEmail: string;
  ccEmails: string[];
  actorName: string;
  relatedId?: string;
  targetTab: string;
  createdAt: string;
  read: boolean;
  readBy?: string[];
  dismissedBy?: string[];
  emailStatus: 'sent' | 'queued_local' | 'failed' | 'skipped';
  emailNote?: string;
  emailSubject: string;
  emailBody: string;
  dedupeKey?: string;
}

interface ProgramRow {
  id: string;
  code: string;
  name: string;
  data: {
    config?: {
      code?: string;
      name?: string;
      orgName?: string;
      primaryColor?: string;
      notificationSettings?: {
        autoEmailEnabled?: boolean;
        notifyOnDeadline?: boolean;
        ccBackupOnOverdue?: boolean;
        remindDaysBefore?: number;
        senderName?: string;
      };
    };
    members?: MemberLike[];
    tasks?: TaskLike[];
    weeklyMeetings?: MeetingLike[];
    notifications?: NotificationLike[];
  };
}

const JS_DAY_TO_VN: Record<number, MeetingLike['day']> = {
  0: 'CN',
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
};

const DAY_LABELS: Record<MeetingLike['day'], string> = {
  T2: 'Thứ 2',
  T3: 'Thứ 3',
  T4: 'Thứ 4',
  T5: 'Thứ 5',
  T6: 'Thứ 6',
  T7: 'Thứ 7',
  CN: 'Chủ nhật',
};

function parsePicNames(pic: string | undefined | null): string[] {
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

function isViewerRole(role: string | undefined | null): boolean {
  const r = (role || '').trim().toLowerCase();
  return r === 'support' || r === 'viewer';
}

function isAllSection(section: string | undefined | null): boolean {
  const q = (section || '').trim().toLowerCase();
  return q === 'all' || q === 'tất cả' || q === 'tat ca' || q === 'cả ban' || q === 'ca ban';
}

function isAllMembersPic(pic: string | undefined | null): boolean {
  const q = (pic || '').trim().toLowerCase();
  if (!q) return false;
  const aliases = new Set(['all', 'all team', 'tất cả', 'tat ca', 'cả team', 'ca team']);
  if (aliases.has(q)) return true;
  return parsePicNames(pic).some((token) => aliases.has(token.toLowerCase()));
}

function getVietnamToday(): { dateStr: string; dayCode: MeetingLike['day']; todayMs: number } {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  const dateStr = `${y}-${m}-${d}`;
  const vnDate = new Date(Number(y), Number(m) - 1, Number(d));
  return {
    dateStr,
    dayCode: JS_DAY_TO_VN[vnDate.getDay()] || 'T2',
    todayMs: vnDate.getTime(),
  };
}

function diffDaysFromToday(dateStr: string, todayMs: number): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!match) return null;
  const targetMs = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
  return Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));
}

function formatShortDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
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

function makeEmailHtml(title: string, message: string, body: string, code: string, name: string, color: string): string {
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(color || '') ? color : '#1D4ED8';
  const escaped = escapeHtml(body).replace(/\n/g, '<br/>');
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;background:#ffffff">
    <div style="background:${safeColor};padding:18px 22px;color:#ffffff">
      <div style="font-size:11px;font-weight:700;letter-spacing:.08em;opacity:.88">${escapeHtml(code)} · TTKT HUB</div>
      <div style="font-size:18px;font-weight:800;margin-top:4px">${escapeHtml(title)}</div>
    </div>
    <div style="padding:20px 22px;color:#1e293b;font-size:14px;line-height:1.6">
      <p style="margin:0 0 12px;font-weight:600">${escapeHtml(message)}</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:13px;color:#334155">${escaped}</div>
      <div style="margin:18px 0 8px">
        <a href="${APP_URL}" style="display:inline-block;background:${safeColor};color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:10px 18px;border-radius:8px">Mở TTKT Hub</a>
      </div>
      <p style="margin:14px 0 0;font-size:12px;color:#64748b">${escapeHtml(name)} — Nhắc tự động 08:00 hàng ngày</p>
      <p style="margin:6px 0 0;font-size:11px;color:#94a3b8">Mẹo: Thêm địa chỉ gửi vào Danh bạ hoặc đánh dấu Quan trọng (★) để không bỏ lỡ thông báo deadline.</p>
    </div>
  </div>`;
}

async function sendEmail(params: {
  to: string[];
  cc: string[];
  subject: string;
  text: string;
  html: string;
  senderName: string;
}): Promise<{ ok: boolean; note: string }> {
  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  const resendKey = (process.env.RESEND_API_KEY || '').trim();

  const seen = new Set<string>();
  const directTo: string[] = [];
  for (const raw of [...params.to, ...params.cc]) {
    const clean = (raw || '').trim();
    const key = clean.toLowerCase();
    if (!clean.includes('@') || seen.has(key)) continue;
    seen.add(key);
    directTo.push(clean);
    if (directTo.length >= 50) break;
  }

  const SEND_CONCURRENCY = 3;

  if (gmailUser && gmailPass) {
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      pool: true,
      maxConnections: SEND_CONCURRENCY,
      maxMessages: 100,
      auth: { user: gmailUser, pass: gmailPass },
    });

    let sentCount = 0;
    let lastError = '';
    try {
      for (let i = 0; i < directTo.length; i += SEND_CONCURRENCY) {
        const batch = directTo.slice(i, i + SEND_CONCURRENCY);
        const results = await Promise.allSettled(
          batch.map((recipient) =>
            transporter.sendMail({
              from: { name: params.senderName, address: gmailUser },
              to: recipient,
              replyTo: gmailUser,
              priority: 'high',
              headers: {
                Importance: 'high',
                'X-Priority': '1',
                'X-MSMail-Priority': 'High',
              },
              subject: params.subject,
              text: params.text,
              html: params.html,
            })
          )
        );
        for (const r of results) {
          if (r.status === 'fulfilled') sentCount += 1;
          else lastError = r.reason instanceof Error ? r.reason.message : 'Lỗi Gmail SMTP';
        }
      }
    } finally {
      transporter.close();
    }

    return sentCount > 0
      ? { ok: true, note: `Đã gửi riêng ${sentCount}/${directTo.length} email` }
      : { ok: false, note: lastError || 'Lỗi Gmail SMTP' };
  }

  if (resendKey) {
    const fromAddr = process.env.EMAIL_FROM || `${params.senderName} <onboarding@resend.dev>`;
    let sentCount = 0;
    let lastError = '';
    for (let i = 0; i < directTo.length; i += SEND_CONCURRENCY) {
      const batch = directTo.slice(i, i + SEND_CONCURRENCY);
      const results = await Promise.allSettled(
        batch.map(async (recipient) => {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: fromAddr,
              to: [recipient],
              headers: { Importance: 'high', 'X-Priority': '1' },
              subject: params.subject,
              text: params.text,
              html: params.html,
            }),
          });
          if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
        })
      );
      for (const r of results) {
        if (r.status === 'fulfilled') sentCount += 1;
        else lastError = r.reason instanceof Error ? r.reason.message : 'Lỗi Resend API';
      }
    }
    return sentCount > 0
      ? { ok: true, note: `Đã gửi riêng ${sentCount}/${directTo.length} email` }
      : { ok: false, note: lastError || 'Lỗi Resend API' };
  }

  return { ok: false, note: 'Chưa cấu hình GMAIL_APP_PASSWORD / RESEND_API_KEY' };
}

export const POST = handleSchedule(async (metadata) => {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || !serviceKey) {
    console.log(`[daily-reminders] ${metadata.executionId}: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY`);
    return;
  }

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };

  const resp = await fetch(`${supabaseUrl}/rest/v1/ttkt_programs?select=id,code,name,data`, { headers });
  if (!resp.ok) {
    console.log(`[daily-reminders] ${metadata.executionId}: Failed to load programs HTTP ${resp.status}`);
    return;
  }

  const rows = (await resp.json()) as ProgramRow[];
  const { dateStr: todayStr, dayCode: todayDayCode, todayMs } = getVietnamToday();

  let totalEmailsSent = 0;
  let programsUpdated = 0;

  for (const row of rows) {
    const program = row.data || {};
    const cfg = program.config || {};
    const ns = cfg.notificationSettings || {};
    if (ns.autoEmailEnabled === false || ns.notifyOnDeadline === false) continue;

    const code = cfg.code || row.code || 'TTKT';
    const name = cfg.name || row.name || code;
    const color = cfg.primaryColor || '#D92D20';
    const senderName = ns.senderName || 'TTKT Hub Bot';
    const remindDays = typeof ns.remindDaysBefore === 'number' ? ns.remindDaysBefore : 2;
    const members = program.members || [];
    const existingNotifs = program.notifications || [];
    const existingKeys = new Set(existingNotifs.map((n) => n.dedupeKey).filter(Boolean));
    const created: NotificationLike[] = [];

    // 1. Scan due/overdue tasks
    for (const task of program.tasks || []) {
      const effectivePic =
        (task.pic || '').trim() || (isAllSection(task.section) ? 'All' : '');
      if (task.status === 'Done' || !task.deadlineFinal || !effectivePic) continue;
      const diff = diffDaysFromToday(task.deadlineFinal, todayMs);
      if (diff === null || diff > remindDays) continue;

      const dedupeKey = `dl-${task.id}-${todayStr}`;
      if (existingKeys.has(dedupeKey)) continue;

      const isAll = isAllMembersPic(effectivePic);
      let to = '';
      let cc: string[] = [];
      let displayName = effectivePic;

      const isOverdue = diff < 0;
      if (isAll) {
        const seen = new Set<string>();
        const emails: string[] = [];
        for (const m of members) {
          if (isViewerRole(m.role)) continue;
          const p = (m.email || '').trim();
          const b = (m.backupEmail || '').trim();
          const chosen = p.includes('@') ? p : b.includes('@') ? b : '';
          const key = chosen.toLowerCase();
          if (!chosen || seen.has(key)) continue;
          seen.add(key);
          emails.push(chosen);
        }
        if (emails.length === 0) continue;
        to = emails[0];
        cc = emails.slice(1);
        displayName = 'All (Cả team)';
      } else {
        const names = parsePicNames(effectivePic);
        const seenPrimary = new Set<string>();
        const primaryEmails: string[] = [];
        const backupCandidates: string[] = [];

        for (const name of names) {
          const picLower = name.toLowerCase();
          const member = members.find(
            (m) =>
              (m.fullName || '').trim().toLowerCase() === picLower ||
              (m.nickname || '').trim().toLowerCase() === picLower
          );
          if (!member || isViewerRole(member.role)) continue;
          const primary = (member.email || '').trim();
          const backup = (member.backupEmail || '').trim();
          const chosen = primary.includes('@') ? primary : backup.includes('@') ? backup : '';
          if (chosen) {
            const key = chosen.toLowerCase();
            if (!seenPrimary.has(key)) {
              seenPrimary.add(key);
              primaryEmails.push(chosen);
            }
          }
          if (isOverdue && ns.ccBackupOnOverdue !== false && backup && backup.includes('@')) {
            backupCandidates.push(backup);
          }
        }

        if (primaryEmails.length === 0) continue;
        const seenCc = new Set<string>(seenPrimary);
        const backupCc: string[] = [];
        for (const b of backupCandidates) {
          const key = b.toLowerCase();
          if (seenCc.has(key)) continue;
          seenCc.add(key);
          backupCc.push(b);
        }

        to = primaryEmails[0];
        cc = [...primaryEmails.slice(1), ...backupCc];
        displayName = names.join(', ') || task.pic;
      }

      const statusLabel = isOverdue
        ? `Trễ ${Math.abs(diff)} ngày`
        : diff === 0
        ? 'Hôm nay'
        : `Còn ${diff} ngày`;
      const subject = isOverdue
        ? `[${code}] Trễ hạn: ${task.name}`
        : `[${code}] Sắp hết hạn: ${task.name}`;
      const message = `${displayName} • ${statusLabel} (Hạn: ${formatShortDate(task.deadlineFinal)})`;
      const body = [
        isAll ? 'Xin chào cả team,' : `Xin chào ${task.pic},`,
        ``,
        `Task "${task.name}" (${task.section || code}) đang ở trạng thái: ${task.status || 'Chưa xong'}.`,
        `Tình trạng hạn: ${statusLabel} (Hạn: ${formatShortDate(task.deadlineFinal)}).`,
        task.reviewer ? `Người duyệt: ${task.reviewer}.` : '',
        !isAll && cc.length > 0 ? `Đã CC liên lạc dự phòng: ${cc.join(', ')}.` : '',
        ``,
        `Vui lòng cập nhật tiến độ sớm trên TTKT Hub nhé!`,
      ]
        .filter(Boolean)
        .join('\n');

      const sent = await sendEmail({
        to: [to],
        cc,
        subject,
        text: body,
        html: makeEmailHtml(subject, message, body, code, name, color),
        senderName,
      });
      if (sent.ok) totalEmailsSent += 1;

      created.push({
        id: `ntf-cron-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: isOverdue ? 'task_overdue' : 'task_due_soon',
        title: subject,
        message,
        recipientName: displayName,
        recipientEmail: to,
        ccEmails: cc,
        actorName: 'TTKT Hub Cron',
        relatedId: task.id,
        targetTab: 'tasks',
        createdAt: new Date().toISOString(),
        read: false,
        readBy: [],
        dismissedBy: [],
        emailStatus: sent.ok ? 'sent' : 'failed',
        emailNote: sent.note,
        emailSubject: subject,
        emailBody: body,
        dedupeKey,
      });
    }

    // 2. Scan today's active weekly meetings
    for (const mtg of program.weeklyMeetings || []) {
      if (!mtg.active || mtg.day !== todayDayCode) continue;
      const dedupeKey = `mtg-${mtg.id}-${todayStr}`;
      if (existingKeys.has(dedupeKey)) continue;

      const targetMembers = (
        mtg.participants === 'ALL'
          ? members
          : mtg.participants === 'CORE'
          ? members.filter((m) => m.role === 'Leader' || m.role === 'Vice-Leader')
          : members.filter((m) => (mtg.customMemberIds || []).includes(m.id))
      ).filter((m) => !isViewerRole(m.role));
      const emails = Array.from(
        new Set(
          targetMembers
            .map((m) => (m.email || '').trim())
            .filter((e) => e.includes('@'))
        )
      );
      if (emails.length === 0) continue;

      const subject = `[${code}] Nhắc họp hôm nay: ${mtg.title} (${DAY_LABELS[mtg.day]} ${mtg.startTime})`;
      const message = `${mtg.title} • Hôm nay ${mtg.startTime}–${mtg.endTime}${mtg.location ? ` · ${mtg.location}` : ''}`;
      const body = [
        `Chào mọi người,`,
        ``,
        `Nhắc lịch họp định kỳ của team diễn ra HÔM NAY (${formatShortDate(todayStr)}):`,
        `• Buổi họp: ${mtg.title}`,
        `• Thời gian: ${DAY_LABELS[mtg.day]}, ${mtg.startTime} – ${mtg.endTime}`,
        mtg.location ? `• Hình thức / Địa điểm: ${mtg.location}` : '',
        mtg.meetingLink ? `• Link họp: ${mtg.meetingLink}` : '',
        mtg.agenda ? `• Nội dung:\n${mtg.agenda}` : '',
        ``,
        `Hẹn gặp mọi người đúng giờ nhé!`,
      ]
        .filter(Boolean)
        .join('\n');

      const sent = await sendEmail({
        to: [emails[0]],
        cc: emails.slice(1),
        subject,
        text: body,
        html: makeEmailHtml(subject, message, body, code, name, color),
        senderName,
      });
      if (sent.ok) totalEmailsSent += 1;

      created.push({
        id: `ntf-cron-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: 'meeting_reminder',
        title: subject,
        message,
        recipientName:
          targetMembers.length > 2
            ? `${targetMembers.slice(0, 2).map((m) => m.fullName).join(', ')} (+${targetMembers.length - 2})`
            : targetMembers.map((m) => m.fullName).join(', '),
        recipientEmail: emails[0],
        ccEmails: emails.slice(1),
        actorName: 'TTKT Hub Cron',
        relatedId: mtg.id,
        targetTab: 'schedule',
        createdAt: new Date().toISOString(),
        read: false,
        readBy: [],
        dismissedBy: [],
        emailStatus: sent.ok ? 'sent' : 'failed',
        emailNote: sent.note,
        emailSubject: subject,
        emailBody: body,
        dedupeKey,
      });
    }

    if (created.length > 0) {
      const nextData = {
        ...program,
        notifications: [...created, ...existingNotifs].slice(0, 100),
      };
      await fetch(`${supabaseUrl}/rest/v1/ttkt_programs?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ data: nextData, updated_at: new Date().toISOString() }),
      });
      programsUpdated += 1;
    }
  }

  console.log(
    `[daily-reminders] ${metadata.executionId}: scanned=${rows.length}, updated=${programsUpdated}, sent=${totalEmailsSent}`
  );
});

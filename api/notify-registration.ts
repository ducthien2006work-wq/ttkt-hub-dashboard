// Vercel Serverless Function (Free Tier) for notifying Owners on new account signups
// and notifying Program Leaders + Owners on join requests (Email + In-App Bell Notification).
// Uses SUPABASE_SERVICE_ROLE_KEY so pending users never read ttkt_programs directly.
import nodemailer from 'nodemailer';

declare const process: { env: Record<string, string | undefined> };

interface IncomingReq {
  method?: string;
  body?: {
    event?: 'account_created' | 'join_request';
    userId?: string;
    email?: string;
    fullName?: string;
    authMethod?: 'email' | 'google';
    programId?: string;
    programLabel?: string;
    onboarding?: {
      nickname?: string;
      phone?: string;
      classUnit?: string;
      note?: string;
      submittedAt?: string;
    };
  };
}

interface OutgoingRes {
  status: (code: number) => OutgoingRes;
  json: (payload: unknown) => void;
}

interface OnboardingData {
  nickname?: string;
  phone?: string;
  classUnit?: string;
  note?: string;
  submittedAt?: string;
  signupNotifiedAt?: string;
  joinNotifiedProgramId?: string;
  joinNotifiedSubmittedAt?: string;
  [key: string]: unknown;
}

interface ProfileRow {
  id: string;
  email: string;
  full_name: string | null;
  role: string | null;
  is_owner?: boolean | null;
  approval_status?: string | null;
  requested_program_id?: string | null;
  onboarding_data?: OnboardingData | null;
}

interface MemberLike {
  fullName?: string;
  email?: string;
  role?: string;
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
      primaryColor?: string;
      notificationSettings?: {
        senderName?: string;
      };
    };
    members?: MemberLike[];
    notifications?: NotificationLike[];
    [key: string]: unknown;
  };
}

const APP_URL = 'https://fyu-ttkt-hub-dashboard.vercel.app';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_RECIPIENTS = 20;
const MAX_NOTIFICATIONS = 100;

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeEmail(raw: string | undefined | null): string {
  const trimmed = (raw || '').trim().toLowerCase();
  return trimmed.includes('@') ? trimmed : '';
}

function dedupeEmails(list: Array<string | undefined | null>, excludeLower?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const email = normalizeEmail(item);
    if (!email || email === excludeLower || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out.slice(0, MAX_RECIPIENTS);
}

function formatVietnamDateTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function getVietnamDateKey(date: Date): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function makeRegistrationEmailHtml(params: {
  badge: string;
  title: string;
  subtitle: string;
  rows: Array<{ label: string; value: string }>;
  ctaLabel: string;
  footerNote: string;
  color: string;
}): string {
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(params.color) ? params.color : '#D92D20';
  const rowsHtml = params.rows
    .map(
      (r) =>
        `<tr>
          <td style="padding:7px 10px 7px 0;font-size:13px;color:#64748b;font-weight:600;vertical-align:top;white-space:nowrap">${escapeHtml(r.label)}</td>
          <td style="padding:7px 0;font-size:13px;color:#0f172a;font-weight:500;vertical-align:top">${escapeHtml(r.value)}</td>
        </tr>`
    )
    .join('');

  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;background:#ffffff">
    <div style="background:${safeColor};padding:18px 22px;color:#ffffff">
      <div style="font-size:11px;font-weight:700;letter-spacing:.08em;opacity:.9">${escapeHtml(params.badge)}</div>
      <div style="font-size:18px;font-weight:800;margin-top:4px">${escapeHtml(params.title)}</div>
    </div>
    <div style="padding:20px 22px;color:#1e293b;font-size:14px;line-height:1.6">
      <p style="margin:0 0 14px">${escapeHtml(params.subtitle)}</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 16px">
        <table style="width:100%;border-collapse:collapse">${rowsHtml}</table>
      </div>
      <div style="margin:18px 0 6px">
        <a href="${APP_URL}" style="display:inline-block;background:${safeColor};color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:10px 18px;border-radius:8px">${escapeHtml(params.ctaLabel)}</a>
      </div>
      <p style="margin:14px 0 0;font-size:12px;color:#64748b">${escapeHtml(params.footerNote)}</p>
      <p style="margin:6px 0 0;font-size:11px;color:#94a3b8">Mẹo: Lưu địa chỉ gửi vào Danh bạ hoặc đánh dấu Quan trọng (★) để luôn nhận thông báo kịp thời.</p>
    </div>
  </div>`;
}

async function sendEmail(params: {
  to: string[];
  subject: string;
  text: string;
  html: string;
  senderName: string;
}): Promise<{ ok: boolean; note: string }> {
  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  const resendKey = (process.env.RESEND_API_KEY || '').trim();

  const recipients = dedupeEmails(params.to);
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
      for (let i = 0; i < recipients.length; i += SEND_CONCURRENCY) {
        const batch = recipients.slice(i, i + SEND_CONCURRENCY);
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
      ? { ok: true, note: `Đã gửi riêng ${sentCount}/${recipients.length} email` }
      : { ok: false, note: lastError || 'Lỗi Gmail SMTP' };
  }

  if (resendKey) {
    const fromAddr = process.env.EMAIL_FROM || `${params.senderName} <onboarding@resend.dev>`;
    let sentCount = 0;
    let lastError = '';
    for (let i = 0; i < recipients.length; i += SEND_CONCURRENCY) {
      const batch = recipients.slice(i, i + SEND_CONCURRENCY);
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
      ? { ok: true, note: `Đã gửi riêng ${sentCount}/${recipients.length} email` }
      : { ok: false, note: lastError || 'Lỗi Resend API' };
  }

  return { ok: false, note: 'Chưa cấu hình GMAIL_APP_PASSWORD / RESEND_API_KEY' };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchProfile(
  supabaseUrl: string,
  headers: Record<string, string>,
  userId: string,
  emailLower: string
): Promise<ProfileRow | null> {
  const select = 'id,email,full_name,role,is_owner,approval_status,requested_program_id,onboarding_data';

  if (userId && UUID_RE.test(userId)) {
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/ttkt_profiles?id=eq.${encodeURIComponent(userId)}&select=${select}&limit=1`,
      { headers }
    );
    if (resp.ok) {
      const rows = (await resp.json()) as ProfileRow[];
      if (rows[0]) return rows[0];
    }
  }

  if (emailLower) {
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/ttkt_profiles?email=ilike.${encodeURIComponent(emailLower)}&select=${select}&limit=1`,
      { headers }
    );
    if (resp.ok) {
      const rows = (await resp.json()) as ProfileRow[];
      if (rows[0]) return rows[0];
    }
  }

  return null;
}

async function fetchOwnerEmails(
  supabaseUrl: string,
  headers: Record<string, string>
): Promise<string[]> {
  const raw: Array<string | undefined | null> = [];

  try {
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/ttkt_profiles?is_owner=eq.true&select=email,full_name`,
      { headers }
    );
    if (resp.ok) {
      const rows = (await resp.json()) as Array<{ email?: string }>;
      for (const r of rows) raw.push(r.email);
    }
  } catch {
    // Fallback to env vars below
  }

  const envAdmins = (process.env.VITE_ADMIN_EMAILS || '').split(/[,;\s]+/);
  for (const e of envAdmins) raw.push(e);
  if (process.env.GMAIL_USER) raw.push(process.env.GMAIL_USER);

  return dedupeEmails(raw);
}

async function fetchProgramByIdOrLatest(
  supabaseUrl: string,
  headers: Record<string, string>,
  programId?: string
): Promise<ProgramRow | null> {
  if (programId) {
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/ttkt_programs?id=eq.${encodeURIComponent(programId)}&select=id,code,name,data&limit=1`,
      { headers }
    );
    if (resp.ok) {
      const rows = (await resp.json()) as ProgramRow[];
      if (rows[0]) return rows[0];
    }
  }

  const latestResp = await fetch(
    `${supabaseUrl}/rest/v1/ttkt_programs?select=id,code,name,data&order=updated_at.desc&limit=1`,
    { headers }
  );
  if (latestResp.ok) {
    const rows = (await latestResp.json()) as ProgramRow[];
    if (rows[0]) return rows[0];
  }

  return null;
}

async function appendProgramNotification(
  supabaseUrl: string,
  headers: Record<string, string>,
  program: ProgramRow,
  notification: NotificationLike
): Promise<void> {
  const currentList = Array.isArray(program.data?.notifications) ? program.data.notifications : [];
  if (
    notification.dedupeKey &&
    currentList.some((n) => n.dedupeKey && n.dedupeKey === notification.dedupeKey)
  ) {
    return;
  }

  const nextData = {
    ...(program.data || {}),
    notifications: [notification, ...currentList].slice(0, MAX_NOTIFICATIONS),
  };

  await fetch(`${supabaseUrl}/rest/v1/ttkt_programs?id=eq.${encodeURIComponent(program.id)}`, {
    method: 'PATCH',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({ data: nextData }),
  });
}

async function patchProfileOnboarding(
  supabaseUrl: string,
  headers: Record<string, string>,
  profileId: string,
  onboardingData: OnboardingData
): Promise<void> {
  await fetch(`${supabaseUrl}/rest/v1/ttkt_profiles?id=eq.${encodeURIComponent(profileId)}`, {
    method: 'PATCH',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({ onboarding_data: onboardingData }),
  });
}

export default async function handler(req: IncomingReq, res: OutgoingRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || !serviceKey) {
    res.status(200).json({ ok: false, error: 'Missing Supabase server credentials' });
    return;
  }

  const body = req.body || {};
  const event = body.event;
  if (event !== 'account_created' && event !== 'join_request') {
    res.status(400).json({ ok: false, error: 'Invalid event type' });
    return;
  }

  const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
  const emailLower = normalizeEmail(body.email);
  if ((!userId || !UUID_RE.test(userId)) && !emailLower) {
    res.status(400).json({ ok: false, error: 'Missing userId or valid email' });
    return;
  }

  const headers: Record<string, string> = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };

  try {
    let profile = await fetchProfile(supabaseUrl, headers, userId, emailLower);
    if (!profile && event === 'account_created') {
      await sleep(350);
      profile = await fetchProfile(supabaseUrl, headers, userId, emailLower);
    }

    if (!profile) {
      res.status(200).json({ ok: false, skipped: true, reason: 'profile_not_found' });
      return;
    }

    if (profile.is_owner === true || profile.approval_status === 'approved') {
      res.status(200).json({ ok: true, skipped: true, reason: 'already_approved' });
      return;
    }

    const registrantEmail = normalizeEmail(profile.email) || emailLower;
    const displayName =
      (typeof body.fullName === 'string' && body.fullName.trim()) ||
      (profile.full_name || '').trim() ||
      registrantEmail.split('@')[0] ||
      'Thành viên mới';
    const existingOb: OnboardingData =
      profile.onboarding_data && typeof profile.onboarding_data === 'object'
        ? profile.onboarding_data
        : {};
    const now = new Date();
    const nowIso = now.toISOString();
    const nowVn = formatVietnamDateTime(now);
    const todayVn = getVietnamDateKey(now);

    const ownerEmails = await fetchOwnerEmails(supabaseUrl, headers);

    if (event === 'account_created') {
      if (existingOb.signupNotifiedAt) {
        res.status(200).json({ ok: true, skipped: true, reason: 'already_notified' });
        return;
      }

      const recipients = dedupeEmails(ownerEmails, registrantEmail);
      await patchProfileOnboarding(supabaseUrl, headers, profile.id, {
        ...existingOb,
        signupNotifiedAt: nowIso,
      });

      if (recipients.length === 0) {
        res.status(200).json({ ok: true, skipped: true, reason: 'no_recipients' });
        return;
      }

      const authMethodLabel =
        body.authMethod === 'google' ? 'Google OAuth' : 'Email / Mật khẩu';
      const subject = `[TTKT Hub] Tài khoản mới vừa đăng ký: ${displayName}`;
      const text = [
        `Có một tài khoản mới vừa được tạo trên TTKT Hub.`,
        `- Họ tên: ${displayName}`,
        `- Email: ${registrantEmail}`,
        `- Phương thức: ${authMethodLabel}`,
        `- Thời gian: ${nowVn}`,
        `- Trạng thái: Đang ở bước điền hồ sơ chờ duyệt (Pending Onboarding)`,
        ``,
        `Mở TTKT Hub: ${APP_URL}`,
      ].join('\n');

      const html = makeRegistrationEmailHtml({
        badge: 'TTKT HUB · TÀI KHOẢN MỚI',
        title: `Tài khoản mới: ${displayName}`,
        subtitle:
          'Có người dùng mới vừa đăng ký tài khoản trên hệ thống TTKT Hub và đang ở bước chờ gửi hồ sơ tham gia chương trình.',
        rows: [
          { label: 'Họ tên', value: displayName },
          { label: 'Email', value: registrantEmail },
          { label: 'Phương thức', value: authMethodLabel },
          { label: 'Thời gian', value: nowVn },
          { label: 'Trạng thái', value: 'Chờ chọn chương trình & duyệt' },
        ],
        ctaLabel: 'Mở TTKT Hub',
        footerNote: 'Email tự động dành riêng cho Owner hệ thống TTKT Hub.',
        color: '#D92D20',
      });

      const sendResult = await sendEmail({
        to: recipients,
        subject,
        text,
        html,
        senderName: 'TTKT Hub Onboarding',
      });

      const latestProgram = await fetchProgramByIdOrLatest(supabaseUrl, headers);
      if (latestProgram) {
        await appendProgramNotification(supabaseUrl, headers, latestProgram, {
          id: `ntf-reg-acct-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: 'member_registration',
          title: 'Tài khoản mới vừa đăng ký',
          message: `${displayName} (${registrantEmail}) vừa tạo tài khoản qua ${authMethodLabel}.`,
          recipientName: 'Owner',
          recipientEmail: recipients[0],
          ccEmails: recipients.slice(1),
          actorName: displayName,
          relatedId: profile.id,
          targetTab: 'members',
          createdAt: nowIso,
          read: false,
          readBy: [],
          dismissedBy: [],
          emailStatus: sendResult.ok ? 'sent' : 'failed',
          emailNote: sendResult.note,
          emailSubject: subject,
          emailBody: text,
          dedupeKey: `reg-acct-${registrantEmail}`,
        });
      }

      res.status(200).json({
        ok: true,
        event,
        notifiedCount: recipients.length,
        emailStatus: sendResult.ok ? 'sent' : 'failed',
        emailNote: sendResult.note,
      });
      return;
    }

    // Branch B: join_request
    const targetProgramId = (
      (typeof body.programId === 'string' && body.programId.trim()) ||
      (profile.requested_program_id || '').trim()
    );
    const submittedAt =
      (body.onboarding?.submittedAt && String(body.onboarding.submittedAt).trim()) ||
      (existingOb.submittedAt && String(existingOb.submittedAt).trim()) ||
      '';

    if (
      targetProgramId &&
      existingOb.joinNotifiedProgramId === targetProgramId &&
      submittedAt &&
      existingOb.joinNotifiedSubmittedAt === submittedAt
    ) {
      res.status(200).json({ ok: true, skipped: true, reason: 'already_notified' });
      return;
    }

    const targetProgram = await fetchProgramByIdOrLatest(supabaseUrl, headers, targetProgramId);
    const progCode =
      (targetProgram?.data?.config?.code || targetProgram?.code || 'TTKT').trim();
    const progName =
      (typeof body.programLabel === 'string' && body.programLabel.trim()) ||
      (targetProgram?.data?.config?.name || targetProgram?.name || progCode).trim();
    const progColor = targetProgram?.data?.config?.primaryColor || '#D92D20';

    // Collect program Leaders + Owners (server-side with service role)
    const candidateEmails: Array<string | undefined | null> = [...ownerEmails];

    if (targetProgram?.data?.members && Array.isArray(targetProgram.data.members)) {
      for (const m of targetProgram.data.members) {
        if (m && m.role === 'Leader' && m.email) {
          candidateEmails.push(m.email);
        }
      }
    }

    if (targetProgramId) {
      try {
        const leadersResp = await fetch(
          `${supabaseUrl}/rest/v1/ttkt_profiles?approval_status=eq.approved&role=eq.Leader&requested_program_id=eq.${encodeURIComponent(targetProgramId)}&select=email,full_name`,
          { headers }
        );
        if (leadersResp.ok) {
          const leaderRows = (await leadersResp.json()) as Array<{ email?: string }>;
          for (const lr of leaderRows) candidateEmails.push(lr.email);
        }
      } catch {
        // Ignore and keep already resolved candidates
      }
    }

    const recipients = dedupeEmails(candidateEmails, registrantEmail);

    await patchProfileOnboarding(supabaseUrl, headers, profile.id, {
      ...existingOb,
      ...(body.onboarding || {}),
      signupNotifiedAt: existingOb.signupNotifiedAt || nowIso,
      joinNotifiedProgramId: targetProgramId || targetProgram?.id || '',
      joinNotifiedSubmittedAt: submittedAt || nowIso,
    });

    if (recipients.length === 0) {
      res.status(200).json({ ok: true, skipped: true, reason: 'no_recipients' });
      return;
    }

    const mergedOb = { ...existingOb, ...(body.onboarding || {}) };
    const phone = String(mergedOb.phone || '').trim() || 'Chưa cung cấp';
    const classUnit = String(mergedOb.classUnit || '').trim() || '—';
    const nickname = String(mergedOb.nickname || '').trim() || '—';
    const note = String(mergedOb.note || '').trim() || '—';

    const subject = `[${progCode}] Thành viên mới xin gia nhập ${progName}: ${displayName}`;
    const text = [
      `Có thành viên mới gửi hồ sơ xin gia nhập team/chương trình.`,
      `- Họ tên: ${displayName}`,
      `- Biệt danh: ${nickname}`,
      `- Email: ${registrantEmail}`,
      `- Chương trình: ${progName} (${progCode})`,
      `- SĐT: ${phone}`,
      `- Lớp/Khóa: ${classUnit}`,
      `- Ghi chú: ${note}`,
      `- Thời gian gửi: ${nowVn}`,
      ``,
      `Vui lòng mở TTKT Hub -> Nhân sự & Follow -> tab "Chờ duyệt" (hoặc /admin) để duyệt và thêm vào team.`,
      `Link: ${APP_URL}`,
    ].join('\n');

    const html = makeRegistrationEmailHtml({
      badge: `${progCode} · ĐĂNG KÝ GIA NHẬP TEAM`,
      title: `${displayName} xin gia nhập ${progCode}`,
      subtitle:
        'Có thành viên mới vừa gửi hồ sơ tham gia chương trình của bạn. Vui lòng vào mục Nhân sự & Follow → Chờ duyệt (hoặc /admin) để xét duyệt.',
      rows: [
        { label: 'Chương trình', value: `${progName} (${progCode})` },
        { label: 'Họ tên', value: displayName },
        { label: 'Biệt danh', value: nickname },
        { label: 'Email', value: registrantEmail },
        { label: 'SĐT', value: phone },
        { label: 'Lớp / Khóa', value: classUnit },
        { label: 'Ghi chú', value: note },
        { label: 'Thời gian', value: nowVn },
      ],
      ctaLabel: 'Mở trang xét duyệt',
      footerNote: `Thông báo tự động gửi tới Leader chương trình ${progCode} và Owner.`,
      color: progColor,
    });

    const sendResult = await sendEmail({
      to: recipients,
      subject,
      text,
      html,
      senderName: targetProgram?.data?.config?.notificationSettings?.senderName || 'TTKT Hub Onboarding',
    });

    if (targetProgram) {
      await appendProgramNotification(supabaseUrl, headers, targetProgram, {
        id: `ntf-reg-join-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: 'member_registration',
        title: 'Thành viên mới xin gia nhập team',
        message: `${displayName} (${registrantEmail}) vừa gửi hồ sơ tham gia ${progCode}.`,
        recipientName: 'Leader / Owner',
        recipientEmail: recipients[0],
        ccEmails: recipients.slice(1),
        actorName: displayName,
        relatedId: profile.id,
        targetTab: 'members',
        createdAt: nowIso,
        read: false,
        readBy: [],
        dismissedBy: [],
        emailStatus: sendResult.ok ? 'sent' : 'failed',
        emailNote: sendResult.note,
        emailSubject: subject,
        emailBody: text,
        dedupeKey: `reg-join-${targetProgram.id}-${registrantEmail}-${submittedAt || todayVn}`,
      });
    }

    res.status(200).json({
      ok: true,
      event,
      notifiedCount: recipients.length,
      emailStatus: sendResult.ok ? 'sent' : 'failed',
      emailNote: sendResult.note,
    });
  } catch (err) {
    res.status(200).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Lỗi xử lý thông báo đăng ký',
    });
  }
}

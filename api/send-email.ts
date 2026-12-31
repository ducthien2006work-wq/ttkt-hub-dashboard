// Vercel Serverless Function (Free Tier) for sending automated emails.
// Primary: Gmail SMTP via App Password (GMAIL_USER + GMAIL_APP_PASSWORD).
// Fallback: Resend API (RESEND_API_KEY + optional EMAIL_FROM).
import nodemailer from 'nodemailer';

declare const process: { env: Record<string, string | undefined> };

interface IncomingReq {
  method?: string;
  body?: {
    to?: string | string[];
    cc?: string[];
    subject?: string;
    html?: string;
    text?: string;
    senderName?: string;
    replyTo?: string;
    priority?: 'high' | 'normal';
  };
}

interface OutgoingRes {
  status: (code: number) => OutgoingRes;
  json: (payload: unknown) => void;
}

const MAX_RECIPIENTS = 50;

export default async function handler(req: IncomingReq, res: OutgoingRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  const resendKey = (process.env.RESEND_API_KEY || '').trim();

  if (!(gmailUser && gmailPass) && !resendKey) {
    res.status(200).json({
      ok: false,
      fallback: true,
      error: 'Chưa cấu hình GMAIL_APP_PASSWORD (hoặc RESEND_API_KEY) trên Vercel',
    });
    return;
  }

  const body = req.body || {};
  const rawTo = Array.isArray(body.to) ? body.to : body.to ? [body.to] : [];
  const rawCc = Array.isArray(body.cc) ? body.cc : [];

  const toSeen = new Set<string>();
  const toList: string[] = [];
  for (const entry of rawTo) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed.includes('@') || toSeen.has(key)) continue;
    toSeen.add(key);
    toList.push(trimmed);
  }

  const ccSeen = new Set<string>(toSeen);
  const ccList: string[] = [];
  for (const entry of rawCc) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed.includes('@') || ccSeen.has(key)) continue;
    ccSeen.add(key);
    ccList.push(trimmed);
  }

  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  if (toList.length === 0 || !subject) {
    res.status(400).json({ ok: false, error: 'Thiếu email người nhận hoặc tiêu đề' });
    return;
  }

  const finalTo = [...toList, ...ccList].slice(0, MAX_RECIPIENTS);

  const senderName = (body.senderName || 'TTKT Hub').trim() || 'TTKT Hub';
  const isHigh = body.priority !== 'normal';
  const priorityHeaders = isHigh
    ? {
        Importance: 'high',
        'X-Priority': '1',
        'X-MSMail-Priority': 'High',
      }
    : undefined;
  const textBody = typeof body.text === 'string' ? body.text : '';
  const htmlBody =
    typeof body.html === 'string' && body.html
      ? body.html
      : `<pre style="font-family:sans-serif">${textBody}</pre>`;

  // Primary path: Gmail SMTP via App Password (individual 1-to-1 To: delivery over pooled SMTP)
  const SEND_CONCURRENCY = 3;
  if (gmailUser && gmailPass) {
    const replyTo =
      typeof body.replyTo === 'string' && body.replyTo.includes('@')
        ? body.replyTo.trim()
        : gmailUser;
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      pool: true,
      maxConnections: SEND_CONCURRENCY,
      maxMessages: 100,
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });

    let sentCount = 0;
    let firstMessageId: string | undefined;
    const failedEmails: string[] = [];
    let lastError = '';

    try {
      for (let i = 0; i < finalTo.length; i += SEND_CONCURRENCY) {
        const batch = finalTo.slice(i, i + SEND_CONCURRENCY);
        const results = await Promise.allSettled(
          batch.map((recipient) =>
            transporter.sendMail({
              from: { name: senderName, address: gmailUser },
              to: recipient,
              replyTo,
              priority: isHigh ? 'high' : 'normal',
              ...(priorityHeaders ? { headers: priorityHeaders } : {}),
              subject,
              text: textBody,
              html: htmlBody,
            })
          )
        );

        results.forEach((result, idx) => {
          if (result.status === 'fulfilled') {
            sentCount += 1;
            if (!firstMessageId) firstMessageId = result.value.messageId;
          } else {
            failedEmails.push(batch[idx]);
            lastError =
              result.reason instanceof Error
                ? result.reason.message
                : 'Lỗi gửi qua Gmail SMTP';
          }
        });
      }
    } finally {
      transporter.close();
    }

    if (sentCount > 0) {
      res.status(200).json({
        ok: true,
        provider: 'gmail',
        id: firstMessageId,
        sentCount,
        total: finalTo.length,
        ...(failedEmails.length > 0 ? { failed: failedEmails } : {}),
      });
      return;
    }

    res.status(200).json({
      ok: false,
      error: lastError || 'Lỗi gửi qua Gmail SMTP',
    });
    return;
  }

  // Fallback path: Resend API (individual 1-to-1 To: delivery)
  const fromAddr = process.env.EMAIL_FROM || `${senderName} <onboarding@resend.dev>`;
  const resendReplyTo =
    typeof body.replyTo === 'string' && body.replyTo.includes('@')
      ? body.replyTo.trim()
      : undefined;

  let sentCount = 0;
  let firstId: string | undefined;
  const failedEmails: string[] = [];
  let lastError = '';

  for (let i = 0; i < finalTo.length; i += SEND_CONCURRENCY) {
    const batch = finalTo.slice(i, i + SEND_CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map(async (recipient) => {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddr,
            to: [recipient],
            ...(resendReplyTo ? { reply_to: resendReplyTo } : {}),
            ...(isHigh ? { headers: { Importance: 'high', 'X-Priority': '1' } } : {}),
            subject,
            html: htmlBody,
            text: textBody,
          }),
        });
        const data = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
        if (!response.ok) {
          throw new Error(data?.message || `Resend HTTP ${response.status}`);
        }
        return data?.id;
      })
    );

    results.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        sentCount += 1;
        if (!firstId && result.value) firstId = result.value;
      } else {
        failedEmails.push(batch[idx]);
        lastError =
          result.reason instanceof Error
            ? result.reason.message
            : 'Lỗi kết nối Resend API';
      }
    });
  }

  if (sentCount > 0) {
    res.status(200).json({
      ok: true,
      provider: 'resend',
      id: firstId,
      sentCount,
      total: finalTo.length,
      ...(failedEmails.length > 0 ? { failed: failedEmails } : {}),
    });
    return;
  }

  res.status(200).json({
    ok: false,
    error: lastError || 'Lỗi kết nối Resend API',
  });
}

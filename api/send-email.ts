// Vercel Serverless Function (Free Tier) for sending automated emails via Resend API
// Set RESEND_API_KEY and optional EMAIL_FROM in Vercel Environment Variables.

interface IncomingReq {
  method?: string;
  body?: {
    to?: string | string[];
    cc?: string[];
    subject?: string;
    html?: string;
    text?: string;
    senderName?: string;
  };
}

interface OutgoingRes {
  status: (code: number) => OutgoingRes;
  json: (payload: unknown) => void;
}

export default async function handler(req: IncomingReq, res: OutgoingRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    res.status(200).json({
      ok: false,
      fallback: true,
      error: 'Chưa cấu hình RESEND_API_KEY trên Vercel',
    });
    return;
  }

  const body = req.body || {};
  const toList = (Array.isArray(body.to) ? body.to : body.to ? [body.to] : []).filter(
    (e) => typeof e === 'string' && e.includes('@')
  );
  const ccList = (Array.isArray(body.cc) ? body.cc : []).filter(
    (e) => typeof e === 'string' && e.includes('@')
  );

  if (toList.length === 0 || !body.subject) {
    res.status(400).json({ ok: false, error: 'Thiếu email người nhận hoặc tiêu đề' });
    return;
  }

  const fromAddr =
    process.env.EMAIL_FROM || `${body.senderName || 'TTKT Hub'} <onboarding@resend.dev>`;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: toList,
        ...(ccList.length > 0 ? { cc: ccList } : {}),
        subject: body.subject,
        html: body.html || `<pre style="font-family:sans-serif">${body.text || ''}</pre>`,
        text: body.text || '',
      }),
    });

    const data = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!response.ok) {
      res.status(200).json({
        ok: false,
        error: data?.message || `Resend HTTP ${response.status}`,
      });
      return;
    }

    res.status(200).json({ ok: true, id: data?.id });
  } catch (err) {
    res.status(200).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Lỗi kết nối Resend API',
    });
  }
}

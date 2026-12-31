import { Member, WeeklyMeeting, WeeklyMeetingDay } from '../types/dashboard';
import { SCHEDULE_DAY_LABELS, formatShortDate, toLocalDateString } from './utils';

export const DAY_TO_JS_WEEKDAY: Record<WeeklyMeetingDay, number> = {
  CN: 0,
  T2: 1,
  T3: 2,
  T4: 3,
  T5: 4,
  T6: 5,
  T7: 6,
};

function parseHourMinute(raw: string, fallbackHour = 20, fallbackMin = 0): { h: number; m: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec((raw || '').trim());
  if (!match) return { h: fallbackHour, m: fallbackMin };
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return { h, m };
}

export function getNextMeetingOccurrence(
  meeting: WeeklyMeeting,
  now: Date = new Date()
): {
  start: Date;
  dateStr: string;
  hoursUntil: number;
  countdownLabel: string;
} {
  const targetDow = DAY_TO_JS_WEEKDAY[meeting.day] ?? 1;
  const { h, m } = parseHourMinute(meeting.startTime, 20, 0);

  const candidate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    h,
    m,
    0,
    0
  );

  let daysAhead = (targetDow - now.getDay() + 7) % 7;
  if (daysAhead === 0 && candidate.getTime() <= now.getTime()) {
    daysAhead = 7;
  }
  candidate.setDate(candidate.getDate() + daysAhead);

  const diffMs = candidate.getTime() - now.getTime();
  const hoursUntil = diffMs / (1000 * 60 * 60);
  const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

  let countdownLabel = '';
  if (daysAhead === 0) {
    if (hoursUntil < 1) {
      const mins = Math.max(1, Math.round(diffMs / 60000));
      countdownLabel = `Còn ${mins} phút`;
    } else {
      const wholeH = Math.floor(hoursUntil);
      const remM = Math.round((hoursUntil - wholeH) * 60);
      countdownLabel = remM > 0 ? `Hôm nay · còn ${wholeH}g${remM}p` : `Hôm nay · ${hhmm}`;
    }
  } else if (daysAhead === 1) {
    countdownLabel = `Ngày mai · ${hhmm}`;
  } else {
    countdownLabel = `Còn ${daysAhead} ngày`;
  }

  return {
    start: candidate,
    dateStr: toLocalDateString(candidate),
    hoursUntil,
    countdownLabel,
  };
}

function isViewerRole(role: string | undefined | null): boolean {
  const r = String(role || '').trim().toLowerCase();
  return r === 'support' || r === 'viewer';
}

export function getMeetingRecipients(
  meeting: WeeklyMeeting,
  members: Member[]
): {
  names: string[];
  emails: string[];
  primaryEmail: string;
  ccEmails: string[];
} {
  let targetMembers: Member[] = [];
  if (meeting.participants === 'ALL') {
    targetMembers = members;
  } else if (meeting.participants === 'CORE') {
    targetMembers = members.filter((m) => m.role === 'Leader' || m.role === 'Vice-Leader');
  } else {
    const idSet = new Set(meeting.customMemberIds || []);
    targetMembers = members.filter((m) => idSet.has(m.id));
  }
  targetMembers = targetMembers.filter((m) => !isViewerRole(m.role));

  const names = targetMembers.map((m) => m.fullName);
  const emailSet = new Set<string>();
  const emails: string[] = [];
  for (const m of targetMembers) {
    const e = (m.email || '').trim();
    if (!e || !e.includes('@')) continue;
    const key = e.toLowerCase();
    if (emailSet.has(key)) continue;
    emailSet.add(key);
    emails.push(e);
  }

  return {
    names,
    emails,
    primaryEmail: emails[0] || '',
    ccEmails: emails.slice(1),
  };
}

export function buildMeetingEmailContent(
  meeting: WeeklyMeeting,
  programCode: string,
  kind: 'updated' | 'reminder'
): { subject: string; body: string } {
  const occ = getNextMeetingOccurrence(meeting);
  const dayLabel = SCHEDULE_DAY_LABELS[meeting.day] || meeting.day;
  const timeRange = `${meeting.startTime}${meeting.endTime ? ` – ${meeting.endTime}` : ''}`;
  const prefix = kind === 'reminder' ? 'Nhắc lịch họp sắp tới' : 'Cập nhật lịch họp tuần';
  const subject = `[${programCode}] ${prefix}: ${meeting.title} (${dayLabel} ${meeting.startTime})`;
  const body = [
    `Chào mọi người,`,
    ``,
    kind === 'reminder'
      ? `Nhắc lịch họp team định kỳ sắp diễn ra (${occ.countdownLabel}):`
      : `Core Team vừa chốt / cập nhật lịch họp định kỳ hàng tuần:`,
    ``,
    `• Buổi họp: ${meeting.title}`,
    `• Lịch cố định: ${dayLabel} hàng tuần, ${timeRange}`,
    `• Buổi tiếp theo: ${formatShortDate(occ.dateStr)} (${occ.countdownLabel})`,
    meeting.location ? `• Hình thức / Địa điểm: ${meeting.location}` : '',
    meeting.meetingLink ? `• Link họp: ${meeting.meetingLink}` : '',
    meeting.agenda ? `• Nội dung dự kiến:\n${meeting.agenda}` : '',
    ``,
    `Vui lòng sắp xếp tham gia đúng giờ. Nếu bận đột xuất, hãy báo sớm cho Lead/Vice nhé!`,
  ]
    .filter(Boolean)
    .join('\n');

  return { subject, body };
}

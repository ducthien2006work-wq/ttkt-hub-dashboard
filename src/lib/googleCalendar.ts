import { WeeklyMeeting, WeeklyMeetingDay } from '../types/dashboard';
import { getNextMeetingOccurrence } from './meetings';

const DAY_TO_RRULE: Record<WeeklyMeetingDay, string> = {
  T2: 'MO',
  T3: 'TU',
  T4: 'WE',
  T5: 'TH',
  T6: 'FR',
  T7: 'SA',
  CN: 'SU',
};

function toYmd(dateStr: string): string {
  const cleaned = (dateStr || '').trim().replace(/-/g, '');
  return /^\d{8}$/.test(cleaned) ? cleaned : '';
}

function addOneDayYmd(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!m) return '';
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  dt.setDate(dt.getDate() + 1);
  return `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function formatHmDigits(hm: string, fallback = '2000'): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hm || '').trim());
  if (!m) return fallback;
  return `${String(Number(m[1])).padStart(2, '0')}${m[2]}`;
}

export function buildStandardFileName(code: string, title: string): string {
  const cleanCode = (code || 'TTKT').trim().toUpperCase();
  const cleanTitle = (title || '').trim();
  return cleanTitle ? `[ĐTN][${cleanCode}] ${cleanTitle}` : `[ĐTN][${cleanCode}] `;
}

export function buildGoogleCalendarUrl(params: {
  title: string;
  details?: string;
  location?: string;
  allDayDate?: string;
  meeting?: WeeklyMeeting;
}): string {
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', params.title || 'TTKT Hub Event');

  if (params.meeting) {
    const occ = getNextMeetingOccurrence(params.meeting);
    const ymd = toYmd(occ.dateStr);
    const startHm = formatHmDigits(params.meeting.startTime, '2000');
    const endHm = formatHmDigits(params.meeting.endTime, '2100');
    url.searchParams.set('dates', `${ymd}T${startHm}00/${ymd}T${endHm}00`);
    url.searchParams.set('ctz', 'Asia/Ho_Chi_Minh');
    const byDay = DAY_TO_RRULE[params.meeting.day] || 'MO';
    url.searchParams.set('recur', `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`);
  } else if (params.allDayDate) {
    const start = toYmd(params.allDayDate);
    const end = addOneDayYmd(params.allDayDate);
    if (start && end) {
      url.searchParams.set('dates', `${start}/${end}`);
    }
  }

  if (params.details) url.searchParams.set('details', params.details);
  if (params.location) url.searchParams.set('location', params.location);
  return url.toString();
}

function escapeIcsText(raw: string): string {
  return (raw || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function downloadMeetingIcs(meeting: WeeklyMeeting, programCode: string): void {
  const occ = getNextMeetingOccurrence(meeting);
  const ymd = toYmd(occ.dateStr);
  const startHm = formatHmDigits(meeting.startTime, '2000');
  const endHm = formatHmDigits(meeting.endTime, '2100');
  const byDay = DAY_TO_RRULE[meeting.day] || 'MO';
  const summary = `[${programCode}] ${meeting.title}`;
  const location = meeting.meetingLink || meeting.location || 'Online';
  const description = [
    meeting.agenda || '',
    meeting.meetingLink ? `Link họp: ${meeting.meetingLink}` : '',
    `Tạo từ TTKT Hub (${programCode})`,
  ]
    .filter(Boolean)
    .join('\n');

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TTKT Hub//Weekly Meeting//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${meeting.id}@ttkt-hub`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Ho_Chi_Minh:${ymd}T${startHm}00`,
    `DTEND;TZID=Asia/Ho_Chi_Minh:${ymd}T${endHm}00`,
    `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Sắp đến giờ họp: ${summary}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `lich-hop-${programCode.toLowerCase()}-${meeting.day.toLowerCase()}.ics`;
  link.click();
  URL.revokeObjectURL(link.href);
}

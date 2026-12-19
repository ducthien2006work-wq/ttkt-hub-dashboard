import { ProgramConfig } from '../types/dashboard';

export function uid(prefix = 'id'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36).slice(-4)}`;
}

export function toLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr) ?? new Date();
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
}

export function subtractDays(dateStr: string, days: number): string {
  return addDays(dateStr, -days);
}

export function formatShortDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr || '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export function formatDayMonth(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  if (!d) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

export interface DeadlineMeta {
  label: string;
  tone: 'late' | 'soon' | 'ok' | 'done' | 'empty';
  daysDiff: number | null;
}

export function getDeadlineMeta(deadlineStr: string, isDone: boolean): DeadlineMeta {
  if (isDone) return { label: 'Đã xong', tone: 'done', daysDiff: null };
  const target = parseLocalDate(deadlineStr);
  if (!target) return { label: 'Chưa có hạn', tone: 'empty', daysDiff: null };

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diff < 0) return { label: `Trễ ${Math.abs(diff)} ngày`, tone: 'late', daysDiff: diff };
  if (diff === 0) return { label: 'Hôm nay!', tone: 'soon', daysDiff: 0 };
  if (diff <= 3) return { label: `Còn ${diff} ngày`, tone: 'soon', daysDiff: diff };
  return { label: `Còn ${diff} ngày`, tone: 'ok', daysDiff: diff };
}

export function formatVND(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function interpolateRuleText(text: string, config: ProgramConfig): string {
  return text
    .replace(/\{\{CODE\}\}/g, config.code || 'CODE')
    .replace(/\{\{EVENT_NAME\}\}/g, config.name || 'TÊN CHƯƠNG TRÌNH')
    .replace(/\{\{ORG_NAME\}\}/g, config.orgName || 'ĐƠN VỊ TỔ CHỨC')
    .replace(/\{\{TAGLINE\}\}/g, config.tagline || 'CHỈN CHU • ĐÚNG GIỜ • RÕ RÀNG')
    .replace(/\{\{HASHTAG\}\}/g, config.hashtag || `#ĐTN #${config.code || 'CODE'}`);
}

export function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace('#', '');
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  if (full.length !== 6) return `rgba(217, 45, 32, ${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function darkenHex(hex: string, amount = 0.16): string {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return hex;
  const r = Math.max(0, Math.round(parseInt(cleaned.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(cleaned.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(cleaned.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export const SCHEDULE_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
export const SCHEDULE_DAY_LABELS: Record<string, string> = {
  T2: 'Thứ 2',
  T3: 'Thứ 3',
  T4: 'Thứ 4',
  T5: 'Thứ 5',
  T6: 'Thứ 6',
  T7: 'Thứ 7',
  CN: 'Chủ nhật',
};
export const SCHEDULE_HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20] as const;

export interface SlotHeatmapInfo {
  key: string;
  day: string;
  hour: number;
  freeCount: number;
  busyCount: number;
  total: number;
  freeRate: number;
  freeMembers: string[];
  busyMembers: string[];
}

export function computeMeetingHeatmap(
  members: { id: string; fullName: string; nickname?: string }[],
  busySchedule: Record<string, string[]>,
  filterIds?: string[]
): {
  grid: Record<string, SlotHeatmapInfo>;
  topSlots: SlotHeatmapInfo[];
} {
  const activeMembers =
    filterIds && filterIds.length > 0
      ? members.filter((m) => filterIds.includes(m.id))
      : members;

  const grid: Record<string, SlotHeatmapInfo> = {};
  const allSlots: SlotHeatmapInfo[] = [];

  for (const day of SCHEDULE_DAYS) {
    for (const hour of SCHEDULE_HOURS) {
      const key = `${day}-${String(hour).padStart(2, '0')}`;
      const freeMembers: string[] = [];
      const busyMembers: string[] = [];
      for (const m of activeMembers) {
        const busy = busySchedule[m.id] || [];
        const label = m.nickname ? `${m.fullName} (${m.nickname})` : m.fullName;
        if (busy.includes(key)) {
          busyMembers.push(label);
        } else {
          freeMembers.push(label);
        }
      }
      const total = activeMembers.length;
      const freeRate = total > 0 ? freeMembers.length / total : 0;
      const info: SlotHeatmapInfo = {
        key,
        day,
        hour,
        freeCount: freeMembers.length,
        busyCount: busyMembers.length,
        total,
        freeRate,
        freeMembers,
        busyMembers,
      };
      grid[key] = info;
      allSlots.push(info);
    }
  }

  const topSlots = [...allSlots]
    .filter((s) => s.total > 0)
    .sort((a, b) => {
      if (b.freeCount !== a.freeCount) return b.freeCount - a.freeCount;
      // Slightly prefer evening slots (18-20) or afternoon (14-17) for student teams
      const score = (h: number) => (h >= 18 && h <= 20 ? 3 : h >= 14 && h <= 17 ? 2 : 1);
      return score(b.hour) - score(a.hour);
    })
    .slice(0, 6);

  return { grid, topSlots };
}

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'TV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function safeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('mailto:')) return trimmed;
  return `https://${trimmed}`;
}

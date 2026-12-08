/**
 * Extracts a YYYY-MM-DD calendar day string from an ISO date or datetime string.
 * Handles both '2026-12-08' and '2026-12-08T14:30:00.000Z' or '2026-12-08T14:30'.
 */
export function toCalendarDay(dateInput: string): string {
  const trimmed = (dateInput || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Compares two calendar days lexicographically (-1 if a < b, 0 if equal, 1 if a > b).
 */
export function compareCalendarDays(a: string, b: string): number {
  const dayA = toCalendarDay(a);
  const dayB = toCalendarDay(b);
  if (dayA < dayB) return -1;
  if (dayA > dayB) return 1;
  return 0;
}

export function todayCalendarDay(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeStayMinutes(arrival: string, departure: string): number {
  if (!arrival || !departure) return 0;
  const start = new Date(arrival).getTime();
  const end = new Date(departure).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
  return Math.round((end - start) / 60000);
}

export function formatStayDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return 'Pass-through';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 && days === 0) parts.push(`${mins}m`);
  return parts.join(' ') || '0m';
}

export function formatDateTimeLabel(value: string): string {
  if (!value) return 'Not scheduled';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(day: string): string {
  const normalized = toCalendarDay(day);
  if (!normalized) return day;
  const [y, m, d] = normalized.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateRange(start: string, end: string): string {
  if (!start && !end) return '';
  if (start && !end) return formatShortDate(start);
  if (!start && end) return formatShortDate(end);
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

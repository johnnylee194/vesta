export function startOfTodayMs(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function endOfTodayMs(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function atDayOffsetMs(daysOffset: number, hour = 9): number {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}

export function nextMondayMs(hour = 9): number {
  const d = new Date();
  const dow = d.getDay();
  const delta = dow === 0 ? 1 : 8 - dow;
  d.setDate(d.getDate() + delta);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}

export function toDateInputValue(ms: number | null): string {
  if (!ms) return '';
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromDateInputValue(val: string, hour = 9): number | null {
  if (!val) return null;
  const parts = val.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], hour, 0, 0, 0).getTime();
}

export function formatShortDate(ms: number | null): string {
  if (!ms) return '';
  const target = new Date(ms);
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.round((targetStart - todayStart) / 86400000);

  if (diffDays === 0) return '今天';
  if (diffDays === 1) return '明天';
  if (diffDays === -1) return '昨天';
  const m = target.getMonth() + 1;
  const d = target.getDate();
  if (target.getFullYear() === today.getFullYear()) {
    return `${m}月${d}日`;
  }
  return `${target.getFullYear()}/${m}/${d}`;
}

export function isOverdueDueDate(dueMs: number | null, now = Date.now()): boolean {
  if (!dueMs) return false;
  return dueMs < startOfTodayMs(now);
}

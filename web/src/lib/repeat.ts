export type RepeatMode = 'fixed_schedule' | 'after_completion';
export type RepeatUnit = 'day' | 'week' | 'month' | 'year';

export interface RepeatRule {
  mode: RepeatMode;
  interval: number; // >= 1
  unit: RepeatUnit;
  weekdays?: number[]; // 0=Sun..6=Sat (for fixed_schedule + week)
  dayOfMonth?: number; // 1..31 (for fixed_schedule + month)
}

export interface RecurringTaskLike {
  defer_date: number | null;
  due_date: number | null;
  reminder_time: number | null;
  repeat_rule: string | null;
}

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function parseRepeatRule(raw: string | null | undefined): RepeatRule | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RepeatRule>;
    if (
      (parsed.mode === 'fixed_schedule' || parsed.mode === 'after_completion') &&
      (parsed.unit === 'day' ||
        parsed.unit === 'week' ||
        parsed.unit === 'month' ||
        parsed.unit === 'year')
    ) {
      const interval = Math.max(1, Math.floor(Number(parsed.interval) || 1));
      const weekdays = Array.isArray(parsed.weekdays)
        ? Array.from(
            new Set(
              parsed.weekdays
                .map((d) => Number(d))
                .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
            )
          ).sort((a, b) => a - b)
        : undefined;
      const dayOfMonth =
        typeof parsed.dayOfMonth === 'number' && parsed.dayOfMonth >= 1 && parsed.dayOfMonth <= 31
          ? Math.floor(parsed.dayOfMonth)
          : undefined;
      return {
        mode: parsed.mode,
        interval,
        unit: parsed.unit,
        weekdays: weekdays && weekdays.length > 0 ? weekdays : undefined,
        dayOfMonth,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function serializeRepeatRule(rule: RepeatRule | null): string | null {
  if (!rule) return null;
  return JSON.stringify(rule);
}

export function formatRepeatRule(raw: string | RepeatRule | null | undefined): string {
  const rule = typeof raw === 'string' ? parseRepeatRule(raw) : raw;
  if (!rule) return '';

  const unitLabel: Record<RepeatUnit, string> = {
    day: '天',
    week: '周',
    month: '个月',
    year: '年',
  };

  if (rule.mode === 'after_completion') {
    return `完成后隔 ${rule.interval} ${unitLabel[rule.unit]}`;
  }

  if (rule.unit === 'day') {
    return rule.interval === 1 ? '每天' : `每 ${rule.interval} 天`;
  }
  if (rule.unit === 'week') {
    const daysText =
      rule.weekdays && rule.weekdays.length > 0
        ? rule.weekdays.map((d) => WEEKDAY_LABELS[d]).join('、')
        : '';
    if (rule.interval === 1) {
      return daysText ? `每${daysText}` : '每周';
    }
    return daysText ? `每 ${rule.interval} 周 (${daysText})` : `每 ${rule.interval} 周`;
  }
  if (rule.unit === 'month') {
    const dayText = rule.dayOfMonth ? ` ${rule.dayOfMonth} 号` : '';
    return rule.interval === 1 ? `每月${dayText}` : `每 ${rule.interval} 个月${dayText}`;
  }
  return rule.interval === 1 ? '每年' : `每 ${rule.interval} 年`;
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function addCalendarInterval(
  baseMs: number,
  interval: number,
  unit: RepeatUnit,
  dayOfMonth?: number
): number {
  const d = new Date(baseMs);
  const hours = d.getHours();
  const minutes = d.getMinutes();
  const seconds = d.getSeconds();
  const ms = d.getMilliseconds();

  if (unit === 'day') {
    d.setDate(d.getDate() + interval);
    return d.getTime();
  }
  if (unit === 'week') {
    d.setDate(d.getDate() + interval * 7);
    return d.getTime();
  }
  if (unit === 'month') {
    const targetDay = dayOfMonth ?? d.getDate();
    const totalMonths = d.getFullYear() * 12 + d.getMonth() + interval;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = totalMonths % 12;
    const clampedDay = Math.min(targetDay, daysInMonth(nextYear, nextMonth));
    return new Date(nextYear, nextMonth, clampedDay, hours, minutes, seconds, ms).getTime();
  }
  // year
  const nextYear = d.getFullYear() + interval;
  const clampedDay = Math.min(d.getDate(), daysInMonth(nextYear, d.getMonth()));
  return new Date(nextYear, d.getMonth(), clampedDay, hours, minutes, seconds, ms).getTime();
}

function addFixedWeekdays(baseMs: number, interval: number, weekdays: number[]): number {
  const base = new Date(baseMs);
  const currentDow = base.getDay();
  const sorted = [...weekdays].sort((a, b) => a - b);

  // Look for a later selected weekday in the same week
  const nextInWeek = sorted.find((dow) => dow > currentDow);
  if (nextInWeek !== undefined) {
    const next = new Date(baseMs);
    next.setDate(next.getDate() + (nextInWeek - currentDow));
    return next.getTime();
  }

  // Otherwise jump forward by `interval` weeks to the first selected weekday
  const firstDow = sorted[0];
  const daysToJump = interval * 7 - currentDow + firstDow;
  const next = new Date(baseMs);
  next.setDate(next.getDate() + daysToJump);
  return next.getTime();
}

function applyTimeOfDay(targetDateMs: number, templateTimeMs: number | null): number {
  const target = new Date(targetDateMs);
  if (templateTimeMs !== null) {
    const tpl = new Date(templateTimeMs);
    target.setHours(tpl.getHours(), tpl.getMinutes(), tpl.getSeconds(), tpl.getMilliseconds());
  } else {
    target.setHours(9, 0, 0, 0);
  }
  return target.getTime();
}

export interface NextOccurrenceDates {
  defer_date: number | null;
  due_date: number | null;
  reminder_time: number | null;
}

export function computeNextOccurrence(
  task: RecurringTaskLike,
  completedAt: number
): NextOccurrenceDates | null {
  const rule = parseRepeatRule(task.repeat_rule);
  if (!rule) return null;

  if (rule.mode === 'after_completion') {
    const anchorDefer = applyTimeOfDay(completedAt, task.defer_date ?? task.due_date);
    const nextDefer = addCalendarInterval(anchorDefer, rule.interval, rule.unit);

    if (task.defer_date !== null && task.due_date !== null) {
      const gap = task.due_date - task.defer_date;
      const nextDue = nextDefer + gap;
      const nextReminder =
        task.reminder_time !== null ? nextDefer + (task.reminder_time - task.defer_date) : null;
      return { defer_date: nextDefer, due_date: nextDue, reminder_time: nextReminder };
    }

    if (task.due_date !== null) {
      const anchorDue = applyTimeOfDay(completedAt, task.due_date);
      const nextDue = addCalendarInterval(anchorDue, rule.interval, rule.unit);
      const nextReminder =
        task.reminder_time !== null ? nextDue + (task.reminder_time - task.due_date) : null;
      return { defer_date: null, due_date: nextDue, reminder_time: nextReminder };
    }

    const nextReminder =
      task.reminder_time !== null && task.defer_date !== null
        ? nextDefer + (task.reminder_time - task.defer_date)
        : null;
    return { defer_date: nextDefer, due_date: null, reminder_time: nextReminder };
  }

  // fixed_schedule
  const primaryAnchor = task.due_date ?? task.defer_date ?? applyTimeOfDay(completedAt, null);
  const advance = (ms: number): number => {
    if (rule.unit === 'week' && rule.weekdays && rule.weekdays.length > 0) {
      return addFixedWeekdays(ms, rule.interval, rule.weekdays);
    }
    return addCalendarInterval(ms, rule.interval, rule.unit, rule.dayOfMonth);
  };

  const nextPrimary = advance(primaryAnchor);
  const delta = nextPrimary - primaryAnchor;

  if (task.due_date !== null && task.defer_date !== null) {
    return {
      defer_date: task.defer_date + delta,
      due_date: nextPrimary,
      reminder_time: task.reminder_time !== null ? task.reminder_time + delta : null,
    };
  }
  if (task.due_date !== null) {
    return {
      defer_date: null,
      due_date: nextPrimary,
      reminder_time: task.reminder_time !== null ? task.reminder_time + delta : null,
    };
  }
  return {
    defer_date: nextPrimary,
    due_date: null,
    reminder_time: task.reminder_time !== null ? task.reminder_time + delta : null,
  };
}

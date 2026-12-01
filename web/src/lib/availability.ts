import { compareOrderVal } from './order';
import type { ActionMode, Project, Task } from '@/types/models';

export type TaskAvailability =
  | 'available'
  | 'deferred'
  | 'blocked'
  | 'paused'
  | 'group'
  | 'completed';

export interface UpcomingDayBucket {
  dateKey: string; // YYYY-MM-DD
  dayStartMs: number;
  label: string;
  isToday: boolean;
  tasks: Task[];
}

export interface AvailabilitySnapshot {
  statusByTaskId: Map<string, TaskAvailability>;
  availableTasks: Task[];
  todayHardTasks: Task[];
  todayFlaggedTasks: Task[];
  todayCount: number;
  dueReviewProjects: Project[];
  overdueHardTasks: Task[];
  upcomingDays: UpcomingDayBucket[];
  upcomingLaterTasks: Task[];
  hiddenNoiseCount: number;
}

const WEEKDAY_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function toLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function endOfLocalDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function isProjectDueForReview(project: Project, now = Date.now()): boolean {
  if (project.is_deleted) return false;
  if (project.status === 'completed') return false;
  if (project.review_interval === null || project.review_interval <= 0) return false;
  const anchor = project.last_reviewed_at ?? project.created_at;
  const nextReviewAt = anchor + project.review_interval * 86400000;
  return nextReviewAt <= now;
}

export function getNextReviewAt(project: Project): number | null {
  if (project.review_interval === null || project.review_interval <= 0) return null;
  const anchor = project.last_reviewed_at ?? project.created_at;
  return anchor + project.review_interval * 86400000;
}

export function computeAvailability(
  projects: Project[],
  tasks: Task[],
  now = Date.now()
): AvailabilitySnapshot {
  const activeProjectsMap = new Map<string, Project>();
  for (const p of projects) {
    if (!p.is_deleted) activeProjectsMap.set(p.id, p);
  }

  const nonDeletedTasks = tasks.filter((t) => !t.is_deleted);
  const statusByTaskId = new Map<string, TaskAvailability>();

  // Group incomplete tasks by project_id -> parent_id
  const incompleteTasks: Task[] = [];
  for (const t of nonDeletedTasks) {
    if (t.status === 1) {
      statusByTaskId.set(t.id, 'completed');
      continue;
    }
    if (t.project_id) {
      const proj = activeProjectsMap.get(t.project_id);
      if (proj && proj.status !== 'active') {
        statusByTaskId.set(t.id, 'paused');
        continue;
      }
    }
    incompleteTasks.push(t);
  }

  const incompleteIds = new Set(incompleteTasks.map((t) => t.id));

  // Build children map scoped by project (or null for Inbox)
  const rootsByScope = new Map<string, Task[]>();
  const childrenByParent = new Map<string, Task[]>();

  for (const t of incompleteTasks) {
    if (t.parent_id && incompleteIds.has(t.parent_id)) {
      const list = childrenByParent.get(t.parent_id) ?? [];
      list.push(t);
      childrenByParent.set(t.parent_id, list);
    } else {
      const scopeKey = t.project_id ?? '__INBOX__';
      const list = rootsByScope.get(scopeKey) ?? [];
      list.push(t);
      rootsByScope.set(scopeKey, list);
    }
  }

  for (const list of rootsByScope.values()) list.sort(compareOrderVal);
  for (const list of childrenByParent.values()) list.sort(compareOrderVal);

  const markSubtree = (task: Task, state: TaskAvailability) => {
    statusByTaskId.set(task.id, state);
    const kids = childrenByParent.get(task.id) ?? [];
    for (const child of kids) {
      markSubtree(child, state);
    }
  };

  const evaluateSiblings = (siblings: Task[], containerMode: ActionMode) => {
    for (let i = 0; i < siblings.length; i++) {
      const task = siblings[i];

      // In sequential containers, only the first incomplete sibling is unblocked
      if (containerMode === 'sequential' && i > 0) {
        markSubtree(task, 'blocked');
        continue;
      }

      // Deferred ancestor hides itself and its entire subtree until defer_date arrives
      if (task.defer_date !== null && task.defer_date > now) {
        markSubtree(task, 'deferred');
        continue;
      }

      const kids = childrenByParent.get(task.id) ?? [];
      if (kids.length > 0) {
        // Leaf Next Action rule: parent with incomplete subtasks is a container group
        statusByTaskId.set(task.id, 'group');
        const nextMode: ActionMode = task.type ?? containerMode;
        evaluateSiblings(kids, nextMode);
      } else {
        statusByTaskId.set(task.id, 'available');
      }
    }
  };

  for (const [scopeKey, roots] of rootsByScope.entries()) {
    const rootMode: ActionMode =
      scopeKey === '__INBOX__'
        ? 'parallel'
        : activeProjectsMap.get(scopeKey)?.type ?? 'parallel';
    evaluateSiblings(roots, rootMode);
  }

  const availableTasks = incompleteTasks
    .filter((t) => statusByTaskId.get(t.id) === 'available')
    .sort(compareOrderVal);

  const todayStart = startOfLocalDay(now);
  const todayEnd = endOfLocalDay(now);

  // Today (圣火台):
  // 1) Hard deadlines due today or overdue (excluding paused projects)
  // 2) Flagged & currently available tasks (excluding duplicates already in hard list)
  const todayHardTasks = incompleteTasks
    .filter((t) => t.due_date !== null && t.due_date <= todayEnd)
    .sort((a, b) => (a.due_date! - b.due_date!) || compareOrderVal(a, b));
  const todayHardIds = new Set(todayHardTasks.map((t) => t.id));

  const todayFlaggedTasks = availableTasks.filter(
    (t) => t.flagged === 1 && !todayHardIds.has(t.id)
  );

  // Review queue
  const dueReviewProjects = projects
    .filter((p) => isProjectDueForReview(p, now))
    .sort((a, b) => (getNextReviewAt(a) ?? 0) - (getNextReviewAt(b) ?? 0));

  // Upcoming buckets (No-anxiety scheduling):
  // - Overdue: strictly missed hard deadlines (`due_date < todayStart`)
  // - 14 day buckets (Today + next 13 days)
  // - Later: scheduled beyond 14 days
  const overdueHardTasks = incompleteTasks
    .filter((t) => t.due_date !== null && t.due_date < todayStart)
    .sort((a, b) => (a.due_date! - b.due_date!) || compareOrderVal(a, b));
  const overdueIds = new Set(overdueHardTasks.map((t) => t.id));

  const upcomingDays: UpcomingDayBucket[] = [];
  const dayBucketByKey = new Map<string, UpcomingDayBucket>();

  for (let offset = 0; offset < 14; offset++) {
    const d = new Date(todayStart);
    d.setDate(d.getDate() + offset);
    const dayStartMs = d.getTime();
    const dateKey = toLocalDateKey(dayStartMs);
    const month = d.getMonth() + 1;
    const day = d.getDate();
    const wd = WEEKDAY_SHORT[d.getDay()];
    const prefix = offset === 0 ? '今天 · ' : offset === 1 ? '明天 · ' : '';
    const bucket: UpcomingDayBucket = {
      dateKey,
      dayStartMs,
      label: `${prefix}${month}月${day}日 ${wd}`,
      isToday: offset === 0,
      tasks: [],
    };
    upcomingDays.push(bucket);
    dayBucketByKey.set(dateKey, bucket);
  }

  const lastWindowEnd = endOfLocalDay(upcomingDays[upcomingDays.length - 1].dayStartMs);
  const upcomingLaterTasks: Task[] = [];

  for (const task of incompleteTasks) {
    if (overdueIds.has(task.id)) continue;
    // Determine primary timeline date for Upcoming:
    // Prefer defer_date if set (planned start), else due_date
    const timelineMs = task.defer_date ?? task.due_date;
    if (timelineMs === null) continue;

    if (timelineMs < todayStart) {
      // Planned start already arrived earlier & not a missed hard deadline -> calmly sits in Today!
      upcomingDays[0].tasks.push(task);
      continue;
    }

    if (timelineMs > lastWindowEnd) {
      upcomingLaterTasks.push(task);
      continue;
    }

    const key = toLocalDateKey(timelineMs);
    const bucket = dayBucketByKey.get(key);
    if (bucket) {
      bucket.tasks.push(task);
    }
  }

  for (const bucket of upcomingDays) {
    bucket.tasks.sort((a, b) => {
      // Hard deadlines first within a day
      const aHasDue = a.due_date !== null ? 0 : 1;
      const bHasDue = b.due_date !== null ? 0 : 1;
      if (aHasDue !== bHasDue) return aHasDue - bHasDue;
      return compareOrderVal(a, b);
    });
  }
  upcomingLaterTasks.sort(
    (a, b) =>
      ((a.defer_date ?? a.due_date ?? 0) - (b.defer_date ?? b.due_date ?? 0)) ||
      compareOrderVal(a, b)
  );

  let hiddenNoiseCount = 0;
  for (const state of statusByTaskId.values()) {
    if (state === 'deferred' || state === 'blocked' || state === 'paused') {
      hiddenNoiseCount++;
    }
  }

  return {
    statusByTaskId,
    availableTasks,
    todayHardTasks,
    todayFlaggedTasks,
    todayCount: todayHardTasks.length + todayFlaggedTasks.length,
    dueReviewProjects,
    overdueHardTasks,
    upcomingDays,
    upcomingLaterTasks,
    hiddenNoiseCount,
  };
}

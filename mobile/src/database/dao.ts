import { getDatabase } from './schema';
import { computeNextOccurrence } from '../lib/repeat';
import { generateId } from '../lib/id';
import type { Project, SyncPullResponse, SyncPushPayload, Tag, Task, TaskTag } from '../types/models';

export type DirtyEntityType = 'projects' | 'tasks' | 'tags' | 'task_tags';

export interface DirtyEntry {
  entity_type: DirtyEntityType;
  entity_id: string;
  updated_at: number;
}

export async function getMeta(key: string): Promise<string | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM sync_meta WHERE key = ?',
    key
  );
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)',
    key,
    value
  );
}

export async function deleteMeta(key: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM sync_meta WHERE key = ?', key);
}

export async function listProjects(): Promise<Project[]> {
  const db = await getDatabase();
  return db.getAllAsync<Project>(
    'SELECT * FROM projects WHERE is_deleted = 0 ORDER BY order_val ASC, created_at ASC'
  );
}

export async function listTasks(): Promise<Task[]> {
  const db = await getDatabase();
  return db.getAllAsync<Task>(
    'SELECT * FROM tasks WHERE is_deleted = 0 ORDER BY status ASC, order_val ASC, created_at ASC'
  );
}

export async function listTags(): Promise<Tag[]> {
  const db = await getDatabase();
  return db.getAllAsync<Tag>('SELECT * FROM tags WHERE is_deleted = 0 ORDER BY name ASC');
}

export async function listTaskTags(): Promise<TaskTag[]> {
  const db = await getDatabase();
  return db.getAllAsync<TaskTag>('SELECT * FROM task_tags WHERE is_deleted = 0');
}

export async function getDirtyCount(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) as cnt FROM dirty_queue');
  return row?.cnt ?? 0;
}

export async function upsertLocalProject(project: Project, markDirty = true): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO projects (
      id, user_id, name, color, type, status, review_interval, last_reviewed_at,
      order_val, is_deleted, updated_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    project.id,
    project.user_id,
    project.name,
    project.color,
    project.type,
    project.status,
    project.review_interval,
    project.last_reviewed_at,
    project.order_val,
    project.is_deleted,
    project.updated_at,
    project.created_at
  );
  if (markDirty) {
    await db.runAsync(
      'INSERT OR REPLACE INTO dirty_queue (entity_type, entity_id, updated_at) VALUES (?, ?, ?)',
      'projects',
      project.id,
      project.updated_at
    );
  }
}

export async function upsertLocalTask(task: Task, markDirty = true): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO tasks (
      id, user_id, project_id, parent_id, content, description, type, priority, flagged,
      defer_date, due_date, reminder_time, repeat_rule, status, completed_at,
      order_val, is_deleted, updated_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    task.id,
    task.user_id,
    task.project_id,
    task.parent_id,
    task.content,
    task.description,
    task.type,
    task.priority,
    task.flagged,
    task.defer_date,
    task.due_date,
    task.reminder_time,
    task.repeat_rule,
    task.status,
    task.completed_at,
    task.order_val,
    task.is_deleted,
    task.updated_at,
    task.created_at
  );
  if (markDirty) {
    await db.runAsync(
      'INSERT OR REPLACE INTO dirty_queue (entity_type, entity_id, updated_at) VALUES (?, ?, ?)',
      'tasks',
      task.id,
      task.updated_at
    );
  }
}

export async function upsertLocalTag(tag: Tag, markDirty = true): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT OR REPLACE INTO tags (id, user_id, name, color, is_deleted, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    tag.id,
    tag.user_id,
    tag.name,
    tag.color,
    tag.is_deleted,
    tag.updated_at
  );
  if (markDirty) {
    await db.runAsync(
      'INSERT OR REPLACE INTO dirty_queue (entity_type, entity_id, updated_at) VALUES (?, ?, ?)',
      'tags',
      tag.id,
      tag.updated_at
    );
  }
}

export async function setLocalTaskTags(taskId: string, tagIds: string[], now = Date.now()): Promise<void> {
  const db = await getDatabase();
  const desired = new Set(tagIds);
  const existingRows = await db.getAllAsync<TaskTag>(
    'SELECT * FROM task_tags WHERE task_id = ?',
    taskId
  );

  await db.withTransactionAsync(async () => {
    for (const row of existingRows) {
      if (!row.is_deleted && !desired.has(row.tag_id)) {
        await db.runAsync(
          'UPDATE task_tags SET is_deleted = 1, updated_at = ? WHERE task_id = ? AND tag_id = ?',
          now,
          taskId,
          row.tag_id
        );
        await db.runAsync(
          'INSERT OR REPLACE INTO dirty_queue (entity_type, entity_id, updated_at) VALUES (?, ?, ?)',
          'task_tags',
          `${taskId}:${row.tag_id}`,
          now
        );
      }
    }

    for (const tagId of desired) {
      await db.runAsync(
        'INSERT OR REPLACE INTO task_tags (task_id, tag_id, is_deleted, updated_at) VALUES (?, ?, 0, ?)',
        taskId,
        tagId,
        now
      );
      await db.runAsync(
        'INSERT OR REPLACE INTO dirty_queue (entity_type, entity_id, updated_at) VALUES (?, ?, ?)',
        'task_tags',
        `${taskId}:${tagId}`,
        now
      );
    }
  });
}

export async function softDeleteTaskCascade(taskId: string): Promise<void> {
  const db = await getDatabase();
  const allTasks = await listTasks();
  const toDelete = new Set<string>([taskId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of allTasks) {
      if (t.parent_id && toDelete.has(t.parent_id) && !toDelete.has(t.id)) {
        toDelete.add(t.id);
        changed = true;
      }
    }
  }
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    for (const id of toDelete) {
      await db.runAsync('UPDATE tasks SET is_deleted = 1, updated_at = ? WHERE id = ?', now, id);
      await db.runAsync(
        'INSERT OR REPLACE INTO dirty_queue (entity_type, entity_id, updated_at) VALUES (?, ?, ?)',
        'tasks',
        id,
        now
      );
    }
  });
}

export async function toggleLocalTaskStatusWithRepeat(task: Task): Promise<Task | null> {
  const db = await getDatabase();
  const now = Date.now();
  const nextStatus = task.status === 1 ? 0 : 1;
  let spawnedTask: Task | null = null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE tasks SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?',
      nextStatus,
      nextStatus === 1 ? now : null,
      now,
      task.id
    );
    await db.runAsync(
      'INSERT OR REPLACE INTO dirty_queue (entity_type, entity_id, updated_at) VALUES (?, ?, ?)',
      'tasks',
      task.id,
      now
    );

    if (nextStatus === 1 && task.repeat_rule) {
      const nextDates = computeNextOccurrence(task, now);
      if (nextDates) {
        const spawnedId = generateId();
        spawnedTask = {
          ...task,
          id: spawnedId,
          defer_date: nextDates.defer_date,
          due_date: nextDates.due_date,
          reminder_time: nextDates.reminder_time,
          status: 0,
          completed_at: null,
          created_at: now + 1,
          updated_at: now + 1,
        };
        await db.runAsync(
          `INSERT OR REPLACE INTO tasks (
            id, user_id, project_id, parent_id, content, description, type, priority, flagged,
            defer_date, due_date, reminder_time, repeat_rule, status, completed_at,
            order_val, is_deleted, updated_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          spawnedTask.id,
          spawnedTask.user_id,
          spawnedTask.project_id,
          spawnedTask.parent_id,
          spawnedTask.content,
          spawnedTask.description,
          spawnedTask.type,
          spawnedTask.priority,
          spawnedTask.flagged,
          spawnedTask.defer_date,
          spawnedTask.due_date,
          spawnedTask.reminder_time,
          spawnedTask.repeat_rule,
          spawnedTask.status,
          spawnedTask.completed_at,
          spawnedTask.order_val,
          spawnedTask.is_deleted,
          spawnedTask.updated_at,
          spawnedTask.created_at
        );
        await db.runAsync(
          'INSERT OR REPLACE INTO dirty_queue (entity_type, entity_id, updated_at) VALUES (?, ?, ?)',
          'tasks',
          spawnedTask.id,
          spawnedTask.updated_at
        );

        const activeTags = await db.getAllAsync<TaskTag>(
          'SELECT * FROM task_tags WHERE task_id = ? AND is_deleted = 0',
          task.id
        );
        for (const tt of activeTags) {
          await db.runAsync(
            'INSERT OR REPLACE INTO task_tags (task_id, tag_id, is_deleted, updated_at) VALUES (?, ?, 0, ?)',
            spawnedId,
            tt.tag_id,
            now + 1
          );
          await db.runAsync(
            'INSERT OR REPLACE INTO dirty_queue (entity_type, entity_id, updated_at) VALUES (?, ?, ?)',
            'task_tags',
            `${spawnedId}:${tt.tag_id}`,
            now + 1
          );
        }
      }
    }
  });

  return spawnedTask;
}

export async function getDirtyPayload(): Promise<{
  payload: SyncPushPayload;
  entries: DirtyEntry[];
}> {
  const db = await getDatabase();
  const entries = await db.getAllAsync<DirtyEntry>(
    'SELECT entity_type, entity_id, updated_at FROM dirty_queue'
  );

  const projects: Project[] = [];
  const tasks: Task[] = [];
  const tags: Tag[] = [];
  const task_tags: TaskTag[] = [];

  for (const entry of entries) {
    if (entry.entity_type === 'projects') {
      const row = await db.getFirstAsync<Project>('SELECT * FROM projects WHERE id = ?', entry.entity_id);
      if (row) projects.push(row);
    } else if (entry.entity_type === 'tasks') {
      const row = await db.getFirstAsync<Task>('SELECT * FROM tasks WHERE id = ?', entry.entity_id);
      if (row) tasks.push(row);
    } else if (entry.entity_type === 'tags') {
      const row = await db.getFirstAsync<Tag>('SELECT * FROM tags WHERE id = ?', entry.entity_id);
      if (row) tags.push(row);
    } else if (entry.entity_type === 'task_tags') {
      const [taskId, tagId] = entry.entity_id.split(':');
      if (taskId && tagId) {
        const row = await db.getFirstAsync<TaskTag>(
          'SELECT * FROM task_tags WHERE task_id = ? AND tag_id = ?',
          taskId,
          tagId
        );
        if (row) task_tags.push(row);
      }
    }
  }

  return {
    payload: { projects, tasks, tags, task_tags },
    entries,
  };
}

export async function clearSyncedDirtyEntries(entries: DirtyEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    for (const entry of entries) {
      await db.runAsync(
        'DELETE FROM dirty_queue WHERE entity_type = ? AND entity_id = ? AND updated_at = ?',
        entry.entity_type,
        entry.entity_id,
        entry.updated_at
      );
    }
  });
}

export async function mergeRemoteData(data: SyncPullResponse): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.execAsync('PRAGMA defer_foreign_keys = ON;');

    for (const p of data.projects ?? []) {
      const existing = await db.getFirstAsync<{ updated_at: number }>(
        'SELECT updated_at FROM projects WHERE id = ?',
        p.id
      );
      if (!existing || p.updated_at >= existing.updated_at) {
        await db.runAsync(
          `INSERT OR REPLACE INTO projects (
            id, user_id, name, color, type, status, review_interval, last_reviewed_at,
            order_val, is_deleted, updated_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          p.id,
          p.user_id,
          p.name,
          p.color ?? null,
          p.type ?? 'parallel',
          p.status ?? 'active',
          p.review_interval ?? 7,
          p.last_reviewed_at ?? null,
          p.order_val ?? null,
          p.is_deleted ? 1 : 0,
          p.updated_at,
          p.created_at
        );
      }
    }

    for (const t of data.tasks ?? []) {
      const existing = await db.getFirstAsync<{ updated_at: number }>(
        'SELECT updated_at FROM tasks WHERE id = ?',
        t.id
      );
      if (!existing || t.updated_at >= existing.updated_at) {
        await db.runAsync(
          `INSERT OR REPLACE INTO tasks (
            id, user_id, project_id, parent_id, content, description, type, priority, flagged,
            defer_date, due_date, reminder_time, repeat_rule, status, completed_at,
            order_val, is_deleted, updated_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          t.id,
          t.user_id,
          t.project_id ?? null,
          t.parent_id ?? null,
          t.content,
          t.description ?? null,
          t.type ?? null,
          t.priority ?? 1,
          t.flagged ? 1 : 0,
          t.defer_date ?? null,
          t.due_date ?? null,
          t.reminder_time ?? null,
          t.repeat_rule ?? null,
          t.status ? 1 : 0,
          t.completed_at ?? null,
          t.order_val ?? null,
          t.is_deleted ? 1 : 0,
          t.updated_at,
          t.created_at
        );
      }
    }

    for (const g of data.tags ?? []) {
      const existing = await db.getFirstAsync<{ updated_at: number }>(
        'SELECT updated_at FROM tags WHERE id = ?',
        g.id
      );
      if (!existing || g.updated_at >= existing.updated_at) {
        await db.runAsync(
          'INSERT OR REPLACE INTO tags (id, user_id, name, color, is_deleted, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          g.id,
          g.user_id,
          g.name,
          g.color ?? null,
          g.is_deleted ? 1 : 0,
          g.updated_at
        );
      }
    }

    for (const tt of data.task_tags ?? []) {
      const existing = await db.getFirstAsync<{ updated_at: number }>(
        'SELECT updated_at FROM task_tags WHERE task_id = ? AND tag_id = ?',
        tt.task_id,
        tt.tag_id
      );
      if (!existing || tt.updated_at >= existing.updated_at) {
        await db.runAsync(
          'INSERT OR REPLACE INTO task_tags (task_id, tag_id, is_deleted, updated_at) VALUES (?, ?, ?, ?)',
          tt.task_id,
          tt.tag_id,
          tt.is_deleted ? 1 : 0,
          tt.updated_at
        );
      }
    }
  });
}

export async function clearLocalUserData(): Promise<void> {
  const db = await getDatabase();
  await db.execAsync(`
    DELETE FROM dirty_queue;
    DELETE FROM task_tags;
    DELETE FROM tags;
    DELETE FROM tasks;
    DELETE FROM projects;
    DELETE FROM sync_meta WHERE key IN ('auth_token', 'auth_user', 'last_sync_at');
  `);
}

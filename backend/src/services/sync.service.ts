import { db } from '../database';
import { SyncPushPayload } from '../types/models';

export const syncService = {
  pull: (userId: string, clientLastSync: number) => {
    const projects = db
      .prepare('SELECT * FROM projects WHERE user_id = ? AND updated_at > ?')
      .all(userId, clientLastSync);
    const tasks = db
      .prepare('SELECT * FROM tasks WHERE user_id = ? AND updated_at > ?')
      .all(userId, clientLastSync);
    const tags = db
      .prepare('SELECT * FROM tags WHERE user_id = ? AND updated_at > ?')
      .all(userId, clientLastSync);
    const task_tags = db
      .prepare(
        `
      SELECT tt.* FROM task_tags tt
      JOIN tasks t ON tt.task_id = t.id
      WHERE t.user_id = ? AND tt.updated_at > ?
    `
      )
      .all(userId, clientLastSync);

    return {
      projects,
      tasks,
      tags,
      task_tags,
      server_timestamp: Date.now(),
    };
  },

  push: (userId: string, payload: SyncPushPayload) => {
    const transaction = db.transaction(() => {
      db.pragma('defer_foreign_keys = ON');
      const now = Date.now();

      // Process projects
      if (payload.projects && Array.isArray(payload.projects)) {
        const insertProject = db.prepare(`
          INSERT INTO projects (
            id, user_id, name, color, type, status, review_interval, last_reviewed_at,
            order_val, is_deleted, updated_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const updateProject = db.prepare(`
          UPDATE projects SET
            name = ?, color = ?, type = ?, status = ?, review_interval = ?, last_reviewed_at = ?,
            order_val = ?, is_deleted = ?, updated_at = ?, created_at = ?
          WHERE id = ? AND user_id = ?
        `);
        const selectProjectGlobal = db.prepare('SELECT user_id, updated_at FROM projects WHERE id = ?');

        for (const project of payload.projects) {
          if (!project.id) continue;
          if (project.user_id && project.user_id !== userId) continue;

          const updatedAt = project.updated_at ?? now;
          const createdAt = project.created_at ?? updatedAt;
          const type = project.type === 'sequential' ? 'sequential' : 'parallel';
          const status =
            project.status === 'on_hold' || project.status === 'completed'
              ? project.status
              : 'active';
          const reviewInterval = project.review_interval === undefined ? 7 : project.review_interval;
          const lastReviewedAt = project.last_reviewed_at ?? null;
          const isDeleted = project.is_deleted ? 1 : 0;

          const existingGlobal = selectProjectGlobal.get(project.id) as
            | { user_id: string; updated_at: number }
            | undefined;

          if (existingGlobal) {
            if (existingGlobal.user_id !== userId) continue;
            if (updatedAt > existingGlobal.updated_at) {
              updateProject.run(
                project.name ?? '',
                project.color ?? null,
                type,
                status,
                reviewInterval,
                lastReviewedAt,
                project.order_val ?? null,
                isDeleted,
                updatedAt,
                createdAt,
                project.id,
                userId
              );
            }
          } else {
            insertProject.run(
              project.id,
              userId,
              project.name ?? '',
              project.color ?? null,
              type,
              status,
              reviewInterval,
              lastReviewedAt,
              project.order_val ?? null,
              isDeleted,
              updatedAt,
              createdAt
            );
          }
        }
      }

      // Process tasks
      if (payload.tasks && Array.isArray(payload.tasks)) {
        const insertTask = db.prepare(`
          INSERT INTO tasks (
            id, user_id, project_id, parent_id, content, description, type, priority, flagged,
            defer_date, due_date, reminder_time, repeat_rule, status, completed_at,
            order_val, is_deleted, updated_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const updateTask = db.prepare(`
          UPDATE tasks SET
            project_id = ?, parent_id = ?, content = ?, description = ?, type = ?, priority = ?,
            flagged = ?, defer_date = ?, due_date = ?, reminder_time = ?, repeat_rule = ?,
            status = ?, completed_at = ?, order_val = ?, is_deleted = ?, updated_at = ?, created_at = ?
          WHERE id = ? AND user_id = ?
        `);
        const selectTaskGlobal = db.prepare('SELECT user_id, updated_at FROM tasks WHERE id = ?');

        for (const task of payload.tasks) {
          if (!task.id) continue;
          if (task.user_id && task.user_id !== userId) continue;

          const updatedAt = task.updated_at ?? now;
          const createdAt = task.created_at ?? updatedAt;
          const taskType =
            task.type === 'parallel' || task.type === 'sequential' ? task.type : null;
          const priority = task.priority ?? 1;
          const flagged = task.flagged ? 1 : 0;
          const status = task.status ? 1 : 0;
          const isDeleted = task.is_deleted ? 1 : 0;
          const repeatRule =
            typeof task.repeat_rule === 'string'
              ? task.repeat_rule
              : task.repeat_rule
                ? JSON.stringify(task.repeat_rule)
                : null;

          const existingGlobal = selectTaskGlobal.get(task.id) as
            | { user_id: string; updated_at: number }
            | undefined;

          if (existingGlobal) {
            if (existingGlobal.user_id !== userId) continue;
            if (updatedAt > existingGlobal.updated_at) {
              updateTask.run(
                task.project_id ?? null,
                task.parent_id ?? null,
                task.content ?? '',
                task.description ?? null,
                taskType,
                priority,
                flagged,
                task.defer_date ?? null,
                task.due_date ?? null,
                task.reminder_time ?? null,
                repeatRule,
                status,
                task.completed_at ?? null,
                task.order_val ?? null,
                isDeleted,
                updatedAt,
                createdAt,
                task.id,
                userId
              );
            }
          } else {
            insertTask.run(
              task.id,
              userId,
              task.project_id ?? null,
              task.parent_id ?? null,
              task.content ?? '',
              task.description ?? null,
              taskType,
              priority,
              flagged,
              task.defer_date ?? null,
              task.due_date ?? null,
              task.reminder_time ?? null,
              repeatRule,
              status,
              task.completed_at ?? null,
              task.order_val ?? null,
              isDeleted,
              updatedAt,
              createdAt
            );
          }
        }
      }

      // Process tags
      if (payload.tags && Array.isArray(payload.tags)) {
        const insertTag = db.prepare(
          'INSERT INTO tags (id, user_id, name, color, is_deleted, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        );
        const updateTag = db.prepare(
          'UPDATE tags SET name = ?, color = ?, is_deleted = ?, updated_at = ? WHERE id = ? AND user_id = ?'
        );
        const selectTagGlobal = db.prepare('SELECT user_id, updated_at FROM tags WHERE id = ?');

        for (const tag of payload.tags) {
          if (!tag.id) continue;
          if (tag.user_id && tag.user_id !== userId) continue;

          const updatedAt = tag.updated_at ?? now;
          const isDeleted = tag.is_deleted ? 1 : 0;
          const existingGlobal = selectTagGlobal.get(tag.id) as
            | { user_id: string; updated_at: number }
            | undefined;

          if (existingGlobal) {
            if (existingGlobal.user_id !== userId) continue;
            if (updatedAt > existingGlobal.updated_at) {
              updateTag.run(tag.name ?? '', tag.color ?? null, isDeleted, updatedAt, tag.id, userId);
            }
          } else {
            insertTag.run(tag.id, userId, tag.name ?? '', tag.color ?? null, isDeleted, updatedAt);
          }
        }
      }

      // Process task_tags
      if (payload.task_tags && Array.isArray(payload.task_tags)) {
        const getTaskTag = db.prepare(
          'SELECT updated_at FROM task_tags WHERE task_id = ? AND tag_id = ?'
        );
        const insertTaskTag = db.prepare(
          'INSERT INTO task_tags (task_id, tag_id, is_deleted, updated_at) VALUES (?, ?, ?, ?)'
        );
        const updateTaskTag = db.prepare(
          'UPDATE task_tags SET is_deleted = ?, updated_at = ? WHERE task_id = ? AND tag_id = ?'
        );
        const checkTaskUser = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?');

        for (const taskTag of payload.task_tags) {
          if (!taskTag.task_id || !taskTag.tag_id) continue;
          const taskOwn = checkTaskUser.get(taskTag.task_id, userId);
          if (!taskOwn) continue;

          const updatedAt = taskTag.updated_at ?? now;
          const isDeleted = taskTag.is_deleted ? 1 : 0;
          const existing = getTaskTag.get(taskTag.task_id, taskTag.tag_id) as
            | { updated_at: number }
            | undefined;

          if (existing) {
            if (updatedAt > existing.updated_at) {
              updateTaskTag.run(isDeleted, updatedAt, taskTag.task_id, taskTag.tag_id);
            }
          } else {
            insertTaskTag.run(taskTag.task_id, taskTag.tag_id, isDeleted, updatedAt);
          }
        }
      }
    });

    transaction();
  },
};

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  ApiError,
  clearAuthSession,
  fetchMe,
  getStoredToken,
  getStoredUser,
  login as apiLogin,
  pullSync,
  pushSync,
  saveAuthSession,
} from '@/api/client';
import {
  clearLocalSnapshot,
  EMPTY_SNAPSHOT,
  loadLocalSnapshot,
  saveLocalSnapshot,
} from '@/lib/cache';
import { compareOrderVal, getOrderBetween } from '@/lib/order';
import { computeNextOccurrence } from '@/lib/repeat';
import type {
  AuthUser,
  LocalSnapshot,
  Project,
  SyncPushPayload,
  Tag,
  Task,
  TaskTag,
} from '@/types/models';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

export interface CreateTaskInput extends Partial<Task> {
  content: string;
  tagIds?: string[];
}

interface VestaContextValue {
  user: AuthUser | null;
  token: string | null;
  authReady: boolean;
  projects: Project[];
  tasks: Task[];
  tags: Tag[];
  taskTags: TaskTag[];
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncAt: number;
  pendingCount: number;
  login: (password: string, username?: string) => Promise<void>;
  logout: () => Promise<void>;
  syncNow: () => Promise<void>;
  createTask: (input: CreateTaskInput) => Task | null;
  updateTask: (id: string, patch: Partial<Task>, tagIds?: string[]) => void;
  deleteTask: (id: string) => void;
  toggleTaskStatus: (id: string) => void;
  moveTaskRelative: (taskId: string, direction: 'up' | 'down', siblingIds: string[]) => void;
  createProject: (input: Partial<Project> & { name: string }) => Project | null;
  updateProject: (id: string, patch: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  moveProjectRelative: (projectId: string, direction: 'up' | 'down') => void;
  createTag: (name: string, color?: string) => Tag | null;
  updateTag: (id: string, patch: Partial<Tag>) => void;
  deleteTag: (id: string) => void;
  setTaskTags: (taskId: string, tagIds: string[]) => void;
  getTaskTagIds: (taskId: string) => string[];
}

const VestaContext = createContext<VestaContextValue | null>(null);

function mergeByKey<T extends { updated_at: number }>(
  existing: T[],
  incoming: T[],
  keyFn: (item: T) => string
): T[] {
  const map = new Map<string, T>();
  for (const item of existing) {
    map.set(keyFn(item), item);
  }
  for (const item of incoming) {
    const k = keyFn(item);
    const prev = map.get(k);
    if (!prev || item.updated_at >= prev.updated_at) {
      map.set(k, item);
    }
  }
  return Array.from(map.values());
}

function applyTaskTagsUpdate(
  prev: LocalSnapshot,
  taskId: string,
  tagIds: string[],
  now: number
): Pick<LocalSnapshot, 'task_tags'> & { dirtyTaskTags: Record<string, TaskTag> } {
  const desired = new Set(tagIds);
  const existingMap = new Map<string, TaskTag>();
  for (const tt of prev.task_tags) {
    existingMap.set(`${tt.task_id}:${tt.tag_id}`, tt);
  }

  const nextDirty: Record<string, TaskTag> = { ...prev.dirty.task_tags };

  // Soft-delete removed bindings
  for (const tt of prev.task_tags) {
    if (tt.task_id === taskId && !tt.is_deleted && !desired.has(tt.tag_id)) {
      const updated: TaskTag = { ...tt, is_deleted: 1, updated_at: now };
      const key = `${tt.task_id}:${tt.tag_id}`;
      existingMap.set(key, updated);
      nextDirty[key] = updated;
    }
  }

  // Upsert desired bindings
  for (const tagId of desired) {
    const key = `${taskId}:${tagId}`;
    const existing = existingMap.get(key);
    if (!existing || existing.is_deleted) {
      const updated: TaskTag = {
        task_id: taskId,
        tag_id: tagId,
        is_deleted: 0,
        updated_at: now,
      };
      existingMap.set(key, updated);
      nextDirty[key] = updated;
    }
  }

  return {
    task_tags: Array.from(existingMap.values()),
    dirtyTaskTags: nextDirty,
  };
}

export const VestaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const [authReady, setAuthReady] = useState(false);

  const [snapshot, setSnapshot] = useState<LocalSnapshot>(EMPTY_SNAPSHOT);
  const snapshotRef = useRef<LocalSnapshot>(EMPTY_SNAPSHOT);
  snapshotRef.current = snapshot;

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle'
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncingRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  const commitSnapshot = useCallback((updater: (prev: LocalSnapshot) => LocalSnapshot) => {
    setSnapshot((prev) => {
      const next = updater(prev);
      snapshotRef.current = next;
      void saveLocalSnapshot(next);
      return next;
    });
  }, []);

  const logout = useCallback(async () => {
    clearAuthSession();
    setToken(null);
    setUser(null);
    setSnapshot(EMPTY_SNAPSHOT);
    snapshotRef.current = EMPTY_SNAPSHOT;
    await clearLocalSnapshot();
  }, []);

  const syncNow = useCallback(async () => {
    if (!getStoredToken() || syncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    syncingRef.current = true;
    setSyncStatus('syncing');
    setSyncError(null);

    try {
      const current = snapshotRef.current;
      const dirtyProjects = Object.values(current.dirty.projects);
      const dirtyTasks = Object.values(current.dirty.tasks);
      const dirtyTags = Object.values(current.dirty.tags);
      const dirtyTaskTags = Object.values(current.dirty.task_tags);

      if (
        dirtyProjects.length > 0 ||
        dirtyTasks.length > 0 ||
        dirtyTags.length > 0 ||
        dirtyTaskTags.length > 0
      ) {
        const payload: SyncPushPayload = {
          projects: dirtyProjects,
          tasks: dirtyTasks,
          tags: dirtyTags,
          task_tags: dirtyTaskTags,
        };
        await pushSync(payload);
      }

      const pulled = await pullSync(current.lastSyncAt);

      commitSnapshot((prev) => {
        const nextDirtyProjects = { ...prev.dirty.projects };
        for (const p of dirtyProjects) {
          if (nextDirtyProjects[p.id]?.updated_at === p.updated_at) {
            delete nextDirtyProjects[p.id];
          }
        }
        const nextDirtyTasks = { ...prev.dirty.tasks };
        for (const t of dirtyTasks) {
          if (nextDirtyTasks[t.id]?.updated_at === t.updated_at) {
            delete nextDirtyTasks[t.id];
          }
        }
        const nextDirtyTags = { ...prev.dirty.tags };
        for (const g of dirtyTags) {
          if (nextDirtyTags[g.id]?.updated_at === g.updated_at) {
            delete nextDirtyTags[g.id];
          }
        }
        const nextDirtyTaskTags = { ...prev.dirty.task_tags };
        for (const tt of dirtyTaskTags) {
          const k = `${tt.task_id}:${tt.tag_id}`;
          if (nextDirtyTaskTags[k]?.updated_at === tt.updated_at) {
            delete nextDirtyTaskTags[k];
          }
        }

        return {
          projects: mergeByKey(prev.projects, pulled.projects, (x) => x.id),
          tasks: mergeByKey(prev.tasks, pulled.tasks, (x) => x.id),
          tags: mergeByKey(prev.tags, pulled.tags, (x) => x.id),
          task_tags: mergeByKey(prev.task_tags, pulled.task_tags, (x) => `${x.task_id}:${x.tag_id}`),
          lastSyncAt: pulled.server_timestamp,
          dirty: {
            projects: nextDirtyProjects,
            tasks: nextDirtyTasks,
            tags: nextDirtyTags,
            task_tags: nextDirtyTaskTags,
          },
        };
      });

      setSyncStatus('idle');
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
      } else {
        setSyncStatus('error');
        setSyncError(err?.message || '同步失败');
      }
    } finally {
      syncingRef.current = false;
    }
  }, [commitSnapshot, logout]);

  const scheduleSync = useCallback(() => {
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      void syncNow();
    }, 350);
  }, [syncNow]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const cached = await loadLocalSnapshot();
      if (!cancelled) {
        setSnapshot(cached);
        snapshotRef.current = cached;
      }

      const storedToken = getStoredToken();
      if (storedToken) {
        try {
          const { user: verifiedUser } = await fetchMe();
          if (!cancelled) {
            saveAuthSession(storedToken, verifiedUser);
            setToken(storedToken);
            setUser(verifiedUser);
          }
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            if (!cancelled) await logout();
          }
        }
      }

      if (!cancelled) {
        setAuthReady(true);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [logout]);

  useEffect(() => {
    if (!authReady || !token) return;
    void syncNow();

    const handleOnline = () => {
      setSyncStatus('idle');
      void syncNow();
    };
    const handleOffline = () => {
      setSyncStatus('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [authReady, token, syncNow]);

  const login = useCallback(
    async (password: string, username?: string) => {
      const res = await apiLogin(password, username);
      saveAuthSession(res.token, res.user);
      setToken(res.token);
      setUser(res.user);
      setAuthReady(true);
      window.setTimeout(() => {
        void syncNow();
      }, 0);
    },
    [syncNow]
  );

  const createTask = useCallback(
    (input: CreateTaskInput): Task | null => {
      if (!user) return null;
      const now = Date.now();
      const siblings = snapshotRef.current.tasks
        .filter(
          (t) =>
            !t.is_deleted &&
            (t.project_id ?? null) === (input.project_id ?? null) &&
            (t.parent_id ?? null) === (input.parent_id ?? null)
        )
        .sort(compareOrderVal);
      const lastOrder = siblings.length > 0 ? siblings[siblings.length - 1].order_val : null;

      const newTask: Task = {
        id: uuidv4(),
        user_id: user.id,
        project_id: input.project_id ?? null,
        parent_id: input.parent_id ?? null,
        content: input.content.trim(),
        description: input.description ?? '',
        type: input.type ?? null,
        priority: input.priority ?? 1,
        flagged: input.flagged ?? 0,
        defer_date: input.defer_date ?? null,
        due_date: input.due_date ?? null,
        reminder_time: input.reminder_time ?? null,
        repeat_rule: input.repeat_rule ?? null,
        status: input.status ?? 0,
        completed_at: input.completed_at ?? null,
        order_val: input.order_val ?? getOrderBetween(lastOrder, null),
        is_deleted: 0,
        created_at: now,
        updated_at: now,
      };

      commitSnapshot((prev) => {
        let nextTaskTags = prev.task_tags;
        let nextDirtyTaskTags = prev.dirty.task_tags;
        if (input.tagIds && input.tagIds.length > 0) {
          const applied = applyTaskTagsUpdate(prev, newTask.id, input.tagIds, now);
          nextTaskTags = applied.task_tags;
          nextDirtyTaskTags = applied.dirtyTaskTags;
        }
        return {
          ...prev,
          tasks: [...prev.tasks, newTask],
          task_tags: nextTaskTags,
          dirty: {
            ...prev.dirty,
            tasks: { ...prev.dirty.tasks, [newTask.id]: newTask },
            task_tags: nextDirtyTaskTags,
          },
        };
      });
      scheduleSync();
      return newTask;
    },
    [user, commitSnapshot, scheduleSync]
  );

  const updateTask = useCallback(
    (id: string, patch: Partial<Task>, tagIds?: string[]) => {
      const now = Date.now();
      commitSnapshot((prev) => {
        const idx = prev.tasks.findIndex((t) => t.id === id);
        if (idx === -1) return prev;
        const updated: Task = {
          ...prev.tasks[idx],
          ...patch,
          updated_at: now,
        };
        const nextTasks = [...prev.tasks];
        nextTasks[idx] = updated;

        let nextTaskTags = prev.task_tags;
        let nextDirtyTaskTags = prev.dirty.task_tags;
        if (tagIds !== undefined) {
          const applied = applyTaskTagsUpdate(prev, id, tagIds, now);
          nextTaskTags = applied.task_tags;
          nextDirtyTaskTags = applied.dirtyTaskTags;
        }

        return {
          ...prev,
          tasks: nextTasks,
          task_tags: nextTaskTags,
          dirty: {
            ...prev.dirty,
            tasks: { ...prev.dirty.tasks, [updated.id]: updated },
            task_tags: nextDirtyTaskTags,
          },
        };
      });
      scheduleSync();
    },
    [commitSnapshot, scheduleSync]
  );

  const deleteTask = useCallback(
    (id: string) => {
      const now = Date.now();
      commitSnapshot((prev) => {
        // Also soft-delete descendant subtasks
        const toDelete = new Set<string>([id]);
        let added = true;
        while (added) {
          added = false;
          for (const t of prev.tasks) {
            if (!t.is_deleted && t.parent_id && toDelete.has(t.parent_id) && !toDelete.has(t.id)) {
              toDelete.add(t.id);
              added = true;
            }
          }
        }

        const nextDirtyTasks = { ...prev.dirty.tasks };
        const nextTasks = prev.tasks.map((t) => {
          if (toDelete.has(t.id) && !t.is_deleted) {
            const deleted: Task = { ...t, is_deleted: 1, updated_at: now };
            nextDirtyTasks[deleted.id] = deleted;
            return deleted;
          }
          return t;
        });

        return {
          ...prev,
          tasks: nextTasks,
          dirty: { ...prev.dirty, tasks: nextDirtyTasks },
        };
      });
      scheduleSync();
    },
    [commitSnapshot, scheduleSync]
  );

  const toggleTaskStatus = useCallback(
    (id: string) => {
      const now = Date.now();
      commitSnapshot((prev) => {
        const idx = prev.tasks.findIndex((t) => t.id === id);
        if (idx === -1) return prev;
        const target = prev.tasks[idx];
        const nextStatus = target.status === 1 ? 0 : 1;
        const updatedTarget: Task = {
          ...target,
          status: nextStatus,
          completed_at: nextStatus === 1 ? now : null,
          updated_at: now,
        };

        const nextTasks = [...prev.tasks];
        nextTasks[idx] = updatedTarget;
        const nextDirtyTasks = {
          ...prev.dirty.tasks,
          [updatedTarget.id]: updatedTarget,
        };
        let nextTaskTags = prev.task_tags;
        let nextDirtyTaskTags = prev.dirty.task_tags;

        // If completing a recurring task, atomically spawn the next occurrence
        if (nextStatus === 1 && target.repeat_rule) {
          const nextDates = computeNextOccurrence(target, now);
          if (nextDates) {
            const spawnedId = uuidv4();
            const spawnedTask: Task = {
              ...target,
              id: spawnedId,
              defer_date: nextDates.defer_date,
              due_date: nextDates.due_date,
              reminder_time: nextDates.reminder_time,
              status: 0,
              completed_at: null,
              created_at: now + 1,
              updated_at: now + 1,
            };
            nextTasks.push(spawnedTask);
            nextDirtyTasks[spawnedTask.id] = spawnedTask;

            // Clone active tags to the spawned recurring instance
            const activeTagIds = prev.task_tags
              .filter((tt) => tt.task_id === target.id && !tt.is_deleted)
              .map((tt) => tt.tag_id);
            if (activeTagIds.length > 0) {
              const applied = applyTaskTagsUpdate(prev, spawnedId, activeTagIds, now + 1);
              nextTaskTags = applied.task_tags;
              nextDirtyTaskTags = applied.dirtyTaskTags;
            }
          }
        }

        return {
          ...prev,
          tasks: nextTasks,
          task_tags: nextTaskTags,
          dirty: {
            ...prev.dirty,
            tasks: nextDirtyTasks,
            task_tags: nextDirtyTaskTags,
          },
        };
      });
      scheduleSync();
    },
    [commitSnapshot, scheduleSync]
  );

  const moveTaskRelative = useCallback(
    (taskId: string, direction: 'up' | 'down', siblingIds: string[]) => {
      const idx = siblingIds.indexOf(taskId);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= siblingIds.length) return;

      const byId = new Map(snapshotRef.current.tasks.map((t) => [t.id, t]));
      const reordered = [...siblingIds];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(targetIdx, 0, moved);

      const prevId = targetIdx > 0 ? reordered[targetIdx - 1] : null;
      const nextId = targetIdx < reordered.length - 1 ? reordered[targetIdx + 1] : null;
      const prevOrder = prevId ? byId.get(prevId)?.order_val ?? null : null;
      const nextOrder = nextId ? byId.get(nextId)?.order_val ?? null : null;

      updateTask(taskId, { order_val: getOrderBetween(prevOrder, nextOrder) });
    },
    [updateTask]
  );

  const createProject = useCallback(
    (input: Partial<Project> & { name: string }): Project | null => {
      if (!user) return null;
      const now = Date.now();
      const sorted = snapshotRef.current.projects
        .filter((p) => !p.is_deleted)
        .sort(compareOrderVal);
      const lastOrder = sorted.length > 0 ? sorted[sorted.length - 1].order_val : null;

      const newProject: Project = {
        id: uuidv4(),
        user_id: user.id,
        name: input.name.trim(),
        color: input.color ?? '#f97316',
        type: input.type ?? 'parallel',
        status: input.status ?? 'active',
        review_interval: input.review_interval === undefined ? 7 : input.review_interval,
        last_reviewed_at: input.last_reviewed_at ?? now,
        order_val: input.order_val ?? getOrderBetween(lastOrder, null),
        is_deleted: 0,
        created_at: now,
        updated_at: now,
      };

      commitSnapshot((prev) => ({
        ...prev,
        projects: [...prev.projects, newProject],
        dirty: {
          ...prev.dirty,
          projects: { ...prev.dirty.projects, [newProject.id]: newProject },
        },
      }));
      scheduleSync();
      return newProject;
    },
    [user, commitSnapshot, scheduleSync]
  );

  const updateProject = useCallback(
    (id: string, patch: Partial<Project>) => {
      const now = Date.now();
      commitSnapshot((prev) => {
        const idx = prev.projects.findIndex((p) => p.id === id);
        if (idx === -1) return prev;
        const updated: Project = { ...prev.projects[idx], ...patch, updated_at: now };
        const nextProjects = [...prev.projects];
        nextProjects[idx] = updated;
        return {
          ...prev,
          projects: nextProjects,
          dirty: {
            ...prev.dirty,
            projects: { ...prev.dirty.projects, [updated.id]: updated },
          },
        };
      });
      scheduleSync();
    },
    [commitSnapshot, scheduleSync]
  );

  const deleteProject = useCallback(
    (id: string) => {
      updateProject(id, { is_deleted: 1 });
    },
    [updateProject]
  );

  const moveProjectRelative = useCallback(
    (projectId: string, direction: 'up' | 'down') => {
      const sorted = snapshotRef.current.projects
        .filter((p) => !p.is_deleted)
        .sort(compareOrderVal);
      const idx = sorted.findIndex((p) => p.id === projectId);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= sorted.length) return;

      const reordered = [...sorted];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(targetIdx, 0, moved);

      const prevOrder = targetIdx > 0 ? reordered[targetIdx - 1].order_val : null;
      const nextOrder = targetIdx < reordered.length - 1 ? reordered[targetIdx + 1].order_val : null;
      updateProject(projectId, { order_val: getOrderBetween(prevOrder, nextOrder) });
    },
    [updateProject]
  );

  const createTag = useCallback(
    (name: string, color = '#64748b'): Tag | null => {
      if (!user) return null;
      const trimmed = name.trim();
      if (!trimmed) return null;
      const now = Date.now();
      const newTag: Tag = {
        id: uuidv4(),
        user_id: user.id,
        name: trimmed,
        color,
        is_deleted: 0,
        updated_at: now,
      };
      commitSnapshot((prev) => ({
        ...prev,
        tags: [...prev.tags, newTag],
        dirty: {
          ...prev.dirty,
          tags: { ...prev.dirty.tags, [newTag.id]: newTag },
        },
      }));
      scheduleSync();
      return newTag;
    },
    [user, commitSnapshot, scheduleSync]
  );

  const updateTag = useCallback(
    (id: string, patch: Partial<Tag>) => {
      const now = Date.now();
      commitSnapshot((prev) => {
        const idx = prev.tags.findIndex((g) => g.id === id);
        if (idx === -1) return prev;
        const updated: Tag = { ...prev.tags[idx], ...patch, updated_at: now };
        const nextTags = [...prev.tags];
        nextTags[idx] = updated;
        return {
          ...prev,
          tags: nextTags,
          dirty: {
            ...prev.dirty,
            tags: { ...prev.dirty.tags, [updated.id]: updated },
          },
        };
      });
      scheduleSync();
    },
    [commitSnapshot, scheduleSync]
  );

  const deleteTag = useCallback(
    (id: string) => {
      updateTag(id, { is_deleted: 1 });
    },
    [updateTag]
  );

  const setTaskTags = useCallback(
    (taskId: string, tagIds: string[]) => {
      const now = Date.now();
      commitSnapshot((prev) => {
        const applied = applyTaskTagsUpdate(prev, taskId, tagIds, now);
        return {
          ...prev,
          task_tags: applied.task_tags,
          dirty: { ...prev.dirty, task_tags: applied.dirtyTaskTags },
        };
      });
      scheduleSync();
    },
    [commitSnapshot, scheduleSync]
  );

  const getTaskTagIds = useCallback(
    (taskId: string) =>
      snapshot.task_tags
        .filter((tt) => tt.task_id === taskId && !tt.is_deleted)
        .map((tt) => tt.tag_id),
    [snapshot.task_tags]
  );

  const pendingCount = useMemo(
    () =>
      Object.keys(snapshot.dirty.projects).length +
      Object.keys(snapshot.dirty.tasks).length +
      Object.keys(snapshot.dirty.tags).length +
      Object.keys(snapshot.dirty.task_tags).length,
    [snapshot.dirty]
  );

  const activeProjects = useMemo(
    () => snapshot.projects.filter((p) => !p.is_deleted).sort(compareOrderVal),
    [snapshot.projects]
  );
  const activeTasks = useMemo(
    () => snapshot.tasks.filter((t) => !t.is_deleted).sort(compareOrderVal),
    [snapshot.tasks]
  );
  const activeTags = useMemo(
    () => snapshot.tags.filter((g) => !g.is_deleted).sort((a, b) => a.name.localeCompare(b.name)),
    [snapshot.tags]
  );
  const activeTaskTags = useMemo(
    () => snapshot.task_tags.filter((tt) => !tt.is_deleted),
    [snapshot.task_tags]
  );

  return (
    <VestaContext.Provider
      value={{
        user,
        token,
        authReady,
        projects: activeProjects,
        tasks: activeTasks,
        tags: activeTags,
        taskTags: activeTaskTags,
        syncStatus,
        syncError,
        lastSyncAt: snapshot.lastSyncAt,
        pendingCount,
        login,
        logout,
        syncNow,
        createTask,
        updateTask,
        deleteTask,
        toggleTaskStatus,
        moveTaskRelative,
        createProject,
        updateProject,
        deleteProject,
        moveProjectRelative,
        createTag,
        updateTag,
        deleteTag,
        setTaskTags,
        getTaskTagIds,
      }}
    >
      {children}
    </VestaContext.Provider>
  );
};

export function useVesta(): VestaContextValue {
  const ctx = useContext(VestaContext);
  if (!ctx) {
    throw new Error('useVesta must be used inside VestaProvider');
  }
  return ctx;
}

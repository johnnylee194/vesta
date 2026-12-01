import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  AppState,
} from 'react-native';
import {
  clearLocalUserData,
  getDirtyCount,
  listProjects,
  listTags,
  listTasks,
  listTaskTags,
  setLocalTaskTags,
  softDeleteTaskCascade,
  toggleLocalTaskStatusWithRepeat,
  upsertLocalProject,
  upsertLocalTag,
  upsertLocalTask,
} from '../database/dao';
import { computeAvailability } from '../lib/availability';
import { compareOrderVal, getOrderBetween } from '../lib/order';
import { generateId } from '../lib/id';
import { atDayOffsetMs, formatShortDate, isOverdueDueDate, nextMondayMs } from '../lib/dateUtils';
import { formatRepeatRule } from '../lib/repeat';
import { runMobileSync } from '../sync/syncManager';
import {
  reconcileTaskNotifications,
  subscribeNotificationActions,
} from '../notifications/scheduler';
import { TaskEditorModal, type MobileTaskFormValue } from '../components/TaskEditorModal';
import { ProjectEditorModal } from '../components/ProjectEditorModal';
import type { AuthUser, Project, Tag, Task, TaskTag } from '../types/models';

type PerspectiveKey = 'today' | 'available' | 'upcoming' | 'review' | 'inbox' | 'logbook' | 'project';

interface WorkspaceScreenProps {
  user: AuthUser;
  onLogout: () => void;
}

export function WorkspaceScreen({ user, onLogout }: WorkspaceScreenProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [taskTags, setTaskTags] = useState<TaskTag[]>([]);
  const [dirtyCount, setDirtyCount] = useState(0);
  const [syncMessage, setSyncMessage] = useState('就绪');
  const [syncing, setSyncing] = useState(false);

  const [perspective, setPerspective] = useState<PerspectiveKey>('today');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [onlyAvailableInProject, setOnlyAvailableInProject] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [selectedReviewProjectId, setSelectedReviewProjectId] = useState<string | null>(null);
  const [rescheduleOpenTaskId, setRescheduleOpenTaskId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [taskModalVisible, setTaskModalVisible] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [defaultParentId, setDefaultParentId] = useState<string | null>(null);
  const [projectModalVisible, setProjectModalVisible] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const reloadLocal = useCallback(async () => {
    const [p, t, g, tt, pending] = await Promise.all([
      listProjects(),
      listTasks(),
      listTags(),
      listTaskTags(),
      getDirtyCount(),
    ]);
    setProjects(p.sort(compareOrderVal));
    setTasks(t);
    setTags(g);
    setTaskTags(tt);
    setDirtyCount(pending);
    void reconcileTaskNotifications(t);
  }, []);

  const triggerSync = useCallback(async () => {
    setSyncing(true);
    setSyncMessage('同步中...');
    const res = await runMobileSync();
    if (res.unauthorized) {
      onLogout();
      return;
    }
    await reloadLocal();
    setSyncing(false);
    setSyncMessage(res.ok ? '已同步' : res.error || '离线暂存');
  }, [onLogout, reloadLocal]);

  useEffect(() => {
    void reloadLocal().then(() => triggerSync());
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void triggerSync();
      }
    });
    const notifSub = subscribeNotificationActions(() => {
      void reloadLocal().then(() => triggerSync());
    });
    return () => {
      sub.remove();
      notifSub.remove();
    };
  }, [reloadLocal, triggerSync]);

  const avail = useMemo(() => computeAvailability(projects, tasks), [projects, tasks]);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const tagById = useMemo(() => new Map(tags.map((g) => [g.id, g])), [tags]);

  const inboxCount = useMemo(
    () => tasks.filter((t) => !t.project_id && t.status === 0).length,
    [tasks]
  );

  const activeProject = useMemo(
    () => (activeProjectId ? projectById.get(activeProjectId) ?? null : null),
    [projectById, activeProjectId]
  );

  const getTaskTagIds = useCallback(
    (taskId: string) => taskTags.filter((tt) => tt.task_id === taskId).map((tt) => tt.tag_id),
    [taskTags]
  );

  const handleSaveTask = async (val: MobileTaskFormValue) => {
    const now = Date.now();
    if (editingTask) {
      await upsertLocalTask(
        {
          ...editingTask,
          content: val.content,
          description: val.description,
          project_id: val.project_id,
          type: val.type,
          flagged: val.flagged,
          defer_date: val.defer_date,
          due_date: val.due_date,
          reminder_time: val.reminder_time,
          repeat_rule: val.repeat_rule,
          updated_at: now,
        },
        true
      );
      await setLocalTaskTags(editingTask.id, val.tagIds, now);
    } else {
      const siblings = tasks
        .filter(
          (t) =>
            (t.project_id ?? null) === (val.project_id ?? null) &&
            (t.parent_id ?? null) === (val.parent_id ?? null)
        )
        .sort(compareOrderVal);
      const lastOrder = siblings.length > 0 ? siblings[siblings.length - 1].order_val : null;
      const newId = generateId();
      await upsertLocalTask(
        {
          id: newId,
          user_id: user.id,
          project_id: val.project_id,
          parent_id: val.parent_id,
          content: val.content,
          description: val.description,
          type: val.type,
          priority: 1,
          flagged: perspective === 'today' ? 1 : val.flagged,
          defer_date: val.defer_date,
          due_date: val.due_date,
          reminder_time: val.reminder_time,
          repeat_rule: val.repeat_rule,
          status: 0,
          completed_at: null,
          order_val: getOrderBetween(lastOrder, null),
          is_deleted: 0,
          created_at: now,
          updated_at: now,
        },
        true
      );
      if (val.tagIds.length > 0) {
        await setLocalTaskTags(newId, val.tagIds, now);
      }
    }
    await reloadLocal();
    void triggerSync();
  };

  const handleToggleTask = async (task: Task) => {
    await toggleLocalTaskStatusWithRepeat(task);
    await reloadLocal();
    void triggerSync();
  };

  const handleToggleFlag = async (task: Task) => {
    await upsertLocalTask({ ...task, flagged: task.flagged ? 0 : 1, updated_at: Date.now() }, true);
    await reloadLocal();
    void triggerSync();
  };

  const handleRescheduleDefer = async (task: Task, nextDeferMs: number) => {
    await upsertLocalTask({ ...task, defer_date: nextDeferMs, updated_at: Date.now() }, true);
    setRescheduleOpenTaskId(null);
    await reloadLocal();
    void triggerSync();
  };

  const handleRescheduleDue = async (task: Task, nextDueMs: number) => {
    await upsertLocalTask({ ...task, due_date: nextDueMs, updated_at: Date.now() }, true);
    setRescheduleOpenTaskId(null);
    await reloadLocal();
    void triggerSync();
  };

  const handleMoveSibling = async (task: Task, siblings: Task[], direction: 'up' | 'down') => {
    const idx = siblings.findIndex((s) => s.id === task.id);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || targetIdx < 0 || targetIdx >= siblings.length) return;

    const reordered = [...siblings];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    const prevOrder = targetIdx > 0 ? reordered[targetIdx - 1].order_val : null;
    const nextOrder = targetIdx < reordered.length - 1 ? reordered[targetIdx + 1].order_val : null;

    await upsertLocalTask(
      { ...task, order_val: getOrderBetween(prevOrder, nextOrder), updated_at: Date.now() },
      true
    );
    await reloadLocal();
    void triggerSync();
  };

  const handleSaveProject = async (data: {
    name: string;
    color: string;
    type: 'parallel' | 'sequential';
    status: 'active' | 'on_hold' | 'completed';
    review_interval: number | null;
  }) => {
    const now = Date.now();
    if (editingProject) {
      await upsertLocalProject({ ...editingProject, ...data, updated_at: now }, true);
    } else {
      const lastOrder = projects.length > 0 ? projects[projects.length - 1].order_val : null;
      const newProj: Project = {
        id: generateId(),
        user_id: user.id,
        ...data,
        last_reviewed_at: now,
        order_val: getOrderBetween(lastOrder, null),
        is_deleted: 0,
        created_at: now,
        updated_at: now,
      };
      await upsertLocalProject(newProj, true);
      setActiveProjectId(newProj.id);
      setPerspective('project');
    }
    await reloadLocal();
    void triggerSync();
  };

  const handleQuickCreateTag = async (name: string): Promise<Tag | null> => {
    const newTag: Tag = {
      id: generateId(),
      user_id: user.id,
      name,
      color: '#64748b',
      is_deleted: 0,
      updated_at: Date.now(),
    };
    await upsertLocalTag(newTag, true);
    await reloadLocal();
    return newTag;
  };

  const renderFlatRow = (task: Task, allowReschedule = false) => {
    const isDone = task.status === 1;
    const overdue = !isDone && isOverdueDueDate(task.due_date);
    const proj = task.project_id ? projectById.get(task.project_id) : null;
    const tTagIds = getTaskTagIds(task.id);
    const showReschedule = allowReschedule && rescheduleOpenTaskId === task.id;

    return (
      <View key={task.id} style={styles.flatRowWrap}>
        <View style={styles.taskRow}>
          <TouchableOpacity onPress={() => void handleToggleTask(task)}>
            <View style={[styles.checkbox, isDone && styles.checkboxDone]} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.taskBody}
            onPress={() => {
              setEditingTask(task);
              setDefaultParentId(task.parent_id);
              setTaskModalVisible(true);
            }}
          >
            <Text style={[styles.taskTitle, isDone && styles.taskTitleDone]}>{task.content}</Text>
            <View style={styles.metaRow}>
              <Text style={styles.metaProj}>{proj ? proj.name : '收件箱'}</Text>
              {task.defer_date ? (
                <Text style={styles.metaDefer}>计划 {formatShortDate(task.defer_date)}</Text>
              ) : null}
              {task.due_date ? (
                <Text style={overdue ? styles.metaOverdue : styles.metaDue}>
                  {overdue ? '逾期 ' : '死线 '}
                  {formatShortDate(task.due_date)}
                </Text>
              ) : null}
              {task.repeat_rule ? (
                <Text style={styles.metaRepeat}>↻ {formatRepeatRule(task.repeat_rule)}</Text>
              ) : null}
              {tTagIds.map((tid) => {
                const tag = tagById.get(tid);
                return tag ? (
                  <Text key={tid} style={styles.metaTag}>
                    #{tag.name}
                  </Text>
                ) : null;
              })}
            </View>
          </TouchableOpacity>

          <View style={styles.rowActions}>
            {allowReschedule && (
              <TouchableOpacity
                style={styles.rescheduleBtn}
                onPress={() =>
                  setRescheduleOpenTaskId((prev) => (prev === task.id ? null : task.id))
                }
              >
                <Text style={styles.rescheduleBtnText}>改期</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => void handleToggleFlag(task)}>
              <Text style={[styles.star, task.flagged ? styles.starActive : undefined]}>
                {task.flagged ? '★' : '☆'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {showReschedule && (
          <View style={styles.rescheduleBar}>
            <TouchableOpacity
              style={styles.resChip}
              onPress={() => void handleRescheduleDefer(task, atDayOffsetMs(0, 9))}
            >
              <Text style={styles.resChipText}>计划今天</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.resChip}
              onPress={() => void handleRescheduleDefer(task, atDayOffsetMs(1, 9))}
            >
              <Text style={styles.resChipText}>计划明天</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.resChip}
              onPress={() => void handleRescheduleDefer(task, atDayOffsetMs(3, 9))}
            >
              <Text style={styles.resChipText}>+3天</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.resChip}
              onPress={() => void handleRescheduleDefer(task, nextMondayMs(9))}
            >
              <Text style={styles.resChipText}>下周一</Text>
            </TouchableOpacity>
            {overdue && (
              <TouchableOpacity
                style={[styles.resChip, styles.resChipDue]}
                onPress={() => void handleRescheduleDue(task, atDayOffsetMs(0, 18))}
              >
                <Text style={styles.resChipDueText}>死线→今天</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderTreeForTasks = (scopedTasks: Task[]) => {
    const validIds = new Set(scopedTasks.map((t) => t.id));
    const map = new Map<string | null, Task[]>();
    for (const t of scopedTasks) {
      const pKey = t.parent_id && validIds.has(t.parent_id) ? t.parent_id : null;
      const list = map.get(pKey) ?? [];
      list.push(t);
      map.set(pKey, list);
    }
    for (const [k, list] of map.entries()) {
      list.sort((a, b) => a.status - b.status || compareOrderVal(a, b));
      map.set(k, list);
    }

    const walk = (parentId: string | null, depth: number): React.ReactNode => {
      const siblings = map.get(parentId) ?? [];
      if (siblings.length === 0) return null;

      return siblings.map((task, idx) => {
        const kids = map.get(task.id) ?? [];
        const hasKids = kids.length > 0;
        const isCollapsed = !!collapsed[task.id];
        const isDone = task.status === 1;
        const overdue = !isDone && isOverdueDueDate(task.due_date);
        const tTagIds = getTaskTagIds(task.id);

        return (
          <View key={task.id}>
            <View style={[styles.taskRow, { paddingLeft: 12 + depth * 18 }]}>
              {hasKids ? (
                <TouchableOpacity
                  style={styles.collapseBtn}
                  onPress={() =>
                    setCollapsed((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                  }
                >
                  <Text style={styles.collapseText}>{isCollapsed ? '▸' : '▾'}</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.collapsePlaceholder} />
              )}

              <TouchableOpacity onPress={() => void handleToggleTask(task)}>
                <View style={[styles.checkbox, isDone && styles.checkboxDone]} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.taskBody}
                onPress={() => {
                  setEditingTask(task);
                  setDefaultParentId(task.parent_id);
                  setTaskModalVisible(true);
                }}
              >
                <Text style={[styles.taskTitle, isDone && styles.taskTitleDone]}>
                  {task.content}
                </Text>
                <View style={styles.metaRow}>
                  {task.defer_date ? (
                    <Text style={styles.metaDefer}>计划 {formatShortDate(task.defer_date)}</Text>
                  ) : null}
                  {task.due_date ? (
                    <Text style={overdue ? styles.metaOverdue : styles.metaDue}>
                      {overdue ? '逾期 ' : '死线 '}
                      {formatShortDate(task.due_date)}
                    </Text>
                  ) : null}
                  {task.repeat_rule ? (
                    <Text style={styles.metaRepeat}>↻ {formatRepeatRule(task.repeat_rule)}</Text>
                  ) : null}
                  {task.type === 'sequential' ? (
                    <Text style={styles.metaSeq}>顺序子步骤</Text>
                  ) : null}
                  {tTagIds.map((tid) => {
                    const tag = tagById.get(tid);
                    return tag ? (
                      <Text key={tid} style={styles.metaTag}>
                        #{tag.name}
                      </Text>
                    ) : null;
                  })}
                </View>
              </TouchableOpacity>

              <View style={styles.rowActions}>
                <TouchableOpacity
                  onPress={() => {
                    setEditingTask(null);
                    setDefaultParentId(task.id);
                    setTaskModalVisible(true);
                  }}
                >
                  <Text style={styles.miniAction}>+子</Text>
                </TouchableOpacity>
                {idx > 0 && (
                  <TouchableOpacity onPress={() => void handleMoveSibling(task, siblings, 'up')}>
                    <Text style={styles.miniAction}>↑</Text>
                  </TouchableOpacity>
                )}
                {idx < siblings.length - 1 && (
                  <TouchableOpacity onPress={() => void handleMoveSibling(task, siblings, 'down')}>
                    <Text style={styles.miniAction}>↓</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => void handleToggleFlag(task)}>
                  <Text style={[styles.star, task.flagged ? styles.starActive : undefined]}>
                    {task.flagged ? '★' : '☆'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
            {hasKids && !isCollapsed && walk(task.id, depth + 1)}
          </View>
        );
      });
    };

    return walk(null, 0);
  };

  const reviewProject = useMemo(() => {
    if (avail.dueReviewProjects.length === 0) return null;
    if (selectedReviewProjectId) {
      const found = avail.dueReviewProjects.find((p) => p.id === selectedReviewProjectId);
      if (found) return found;
    }
    return avail.dueReviewProjects[0];
  }, [avail.dueReviewProjects, selectedReviewProjectId]);

  const headerTitle =
    perspective === 'today'
      ? '🔥 今日聚焦'
      : perspective === 'available'
        ? '⚡ 可用行动池'
        : perspective === 'upcoming'
          ? '📅 日程预测'
          : perspective === 'review'
            ? '🔄 定期检视'
            : perspective === 'inbox'
              ? '📥 收件箱'
              : perspective === 'logbook'
                ? '✓ 已完成日志'
                : activeProject?.name || '项目';

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return tasks.filter(
      (t) =>
        t.content.toLowerCase().includes(q) ||
        (t.description && t.description.toLowerCase().includes(q))
    );
  }, [tasks, searchQuery]);

  const completedLogbook = useMemo(
    () =>
      tasks
        .filter((t) => t.status === 1)
        .sort((a, b) => (b.completed_at ?? b.updated_at) - (a.completed_at ?? a.updated_at)),
    [tasks]
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>{headerTitle}</Text>
          <Text style={styles.headerSub}>
            {syncMessage}
            {dirtyCount > 0 ? ` · ${dirtyCount} 条待推送` : ''}
          </Text>
        </View>
        <View style={styles.headerBtns}>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => {
              setSearchOpen((prev) => !prev);
              setSearchQuery('');
            }}
          >
            <Text style={styles.headerBtnText}>{searchOpen ? '收起' : '搜索'}</Text>
          </TouchableOpacity>
          {perspective === 'project' && activeProject && (
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => {
                setEditingProject(activeProject);
                setProjectModalVisible(true);
              }}
            >
              <Text style={styles.headerBtnText}>设置</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => void triggerSync()}
            disabled={syncing}
          >
            <Text style={styles.headerBtnText}>{syncing ? '同步中' : '同步'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={async () => {
              await clearLocalUserData();
              onLogout();
            }}
          >
            <Text style={styles.headerBtnText}>退出</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Primary 5-Perspective Navigation Bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.navBar}
        contentContainerStyle={styles.navBarContent}
      >
        {(
          [
            { key: 'today', label: '今日', count: avail.todayCount },
            { key: 'available', label: '可用', count: avail.availableTasks.length },
            { key: 'upcoming', label: '日程', count: avail.overdueHardTasks.length, alert: true },
            { key: 'review', label: '检视', count: avail.dueReviewProjects.length, warn: true },
            { key: 'inbox', label: '收件箱', count: inboxCount },
            { key: 'logbook', label: '已完成', count: 0 },
          ] as Array<{
            key: PerspectiveKey;
            label: string;
            count: number;
            alert?: boolean;
            warn?: boolean;
          }>
        ).map((tab) => {
          const active = perspective === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.navPill, active && styles.navPillActive]}
              onPress={() => {
                setPerspective(tab.key);
                setActiveProjectId(null);
              }}
            >
              <Text style={[styles.navPillText, active && styles.navPillActiveText]}>
                {tab.label}
              </Text>
              {tab.count > 0 && (
                <Text
                  style={[
                    styles.badgeText,
                    active
                      ? styles.badgeTextActive
                      : tab.alert
                        ? styles.badgeAlert
                        : tab.warn
                          ? styles.badgeWarn
                          : undefined,
                  ]}
                >
                  {tab.count}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}

        {projects.map((p) => {
          const active = perspective === 'project' && activeProjectId === p.id;
          return (
            <TouchableOpacity
              key={p.id}
              style={[styles.navPill, active && styles.navPillActive]}
              onPress={() => {
                setActiveProjectId(p.id);
                setPerspective('project');
              }}
            >
              <View style={[styles.projDot, { backgroundColor: p.color || '#ea580c' }]} />
              <Text style={[styles.navPillText, active && styles.navPillActiveText]}>
                {p.name}
                {p.status === 'on_hold' ? ' (暂停)' : ''}
              </Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={styles.navAddPill}
          onPress={() => {
            setEditingProject(null);
            setProjectModalVisible(true);
          }}
        >
          <Text style={styles.navAddText}>+ 项目</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Instant Search Bar */}
      {searchOpen && (
        <View style={styles.searchBarWrap}>
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="搜索全部任务（含已完成）..."
            autoFocus
          />
        </View>
      )}

      {/* Main Content */}
      <ScrollView style={styles.list} contentContainerStyle={{ paddingBottom: 96 }}>
        {/* SEARCH RESULTS OVERRIDE */}
        {searchOpen && searchQuery.trim().length > 0 ? (
          <View>
            {searchResults.length === 0 ? (
              <Text style={styles.empty}>未找到匹配“{searchQuery}”的任务</Text>
            ) : (
              searchResults.map((t) => renderFlatRow(t, true))
            )}
          </View>
        ) : (
          <>
        {/* TODAY */}
        {perspective === 'today' && (
          <View>
            {avail.todayCount === 0 ? (
              <Text style={styles.empty}>圣火台已清空，可前往「可用」行动池点亮星标</Text>
            ) : (
              <>
                {avail.todayHardTasks.length > 0 && (
                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionTitleRed}>
                      硬性死线（逾期 / 今日截止 · {avail.todayHardTasks.length}）
                    </Text>
                    {avail.todayHardTasks.map((t) => renderFlatRow(t, true))}
                  </View>
                )}
                {avail.todayFlaggedTasks.length > 0 && (
                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionTitleAmber}>
                      星标聚焦（{avail.todayFlaggedTasks.length}）
                    </Text>
                    {avail.todayFlaggedTasks.map((t) => renderFlatRow(t, true))}
                  </View>
                )}
              </>
            )}
          </View>
        )}

        {/* AVAILABLE */}
        {perspective === 'available' && (
          <View>
            {avail.hiddenNoiseCount > 0 && (
              <View style={styles.noiseBanner}>
                <Text style={styles.noiseBannerText}>
                  已静默屏蔽 {avail.hiddenNoiseCount} 项未到开始日、前置阻塞或已搁置任务
                </Text>
              </View>
            )}
            {avail.availableTasks.length === 0 ? (
              <Text style={styles.empty}>当前没有可执行行动</Text>
            ) : (
              avail.availableTasks.map((t) => renderFlatRow(t, true))
            )}
          </View>
        )}

        {/* UPCOMING */}
        {perspective === 'upcoming' && (
          <View>
            {avail.overdueHardTasks.length > 0 && (
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitleRed}>
                  已逾期硬性死线（{avail.overdueHardTasks.length}）
                </Text>
                {avail.overdueHardTasks.map((t) => renderFlatRow(t, true))}
              </View>
            )}
            {avail.upcomingDays.map((bucket) => (
              <View key={bucket.dateKey} style={styles.dayBucket}>
                <Text style={[styles.dayHeader, bucket.isToday && styles.dayHeaderToday]}>
                  {bucket.label} {bucket.tasks.length > 0 ? `(${bucket.tasks.length})` : ''}
                </Text>
                {bucket.tasks.length === 0 ? (
                  <Text style={styles.dayEmpty}>暂无排期</Text>
                ) : (
                  bucket.tasks.map((t) => renderFlatRow(t, true))
                )}
              </View>
            ))}
          </View>
        )}

        {/* REVIEW */}
        {perspective === 'review' && (
          <View>
            {avail.dueReviewProjects.length === 0 ? (
              <Text style={styles.empty}>所有项目均已完成定期检视，系统秩序井然 ✓</Text>
            ) : (
              <View style={{ padding: 14 }}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, marginBottom: 12 }}
                >
                  {avail.dueReviewProjects.map((proj) => {
                    const active = reviewProject?.id === proj.id;
                    return (
                      <TouchableOpacity
                        key={proj.id}
                        style={[styles.navPill, active && styles.navPillActive]}
                        onPress={() => setSelectedReviewProjectId(proj.id)}
                      >
                        <Text style={[styles.navPillText, active && styles.navPillActiveText]}>
                          {proj.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {reviewProject && (
                  <View style={styles.reviewCard}>
                    <Text style={styles.reviewProjTitle}>{reviewProject.name}</Text>
                    <Text style={styles.reviewProjSub}>
                      {reviewProject.type === 'sequential' ? '顺序推进' : '平行推进'} ·{' '}
                      {reviewProject.status === 'on_hold' ? '暂停搁置' : '进行中'} · 每{' '}
                      {reviewProject.review_interval} 天检视
                    </Text>

                    <View style={styles.reviewActionRow}>
                      <TouchableOpacity
                        style={styles.reviewPauseBtn}
                        onPress={async () => {
                          await upsertLocalProject(
                            {
                              ...reviewProject,
                              status: reviewProject.status === 'on_hold' ? 'active' : 'on_hold',
                              updated_at: Date.now(),
                            },
                            true
                          );
                          await reloadLocal();
                          void triggerSync();
                        }}
                      >
                        <Text style={styles.reviewPauseText}>
                          {reviewProject.status === 'on_hold' ? '恢复进行' : '暂停搁置'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.reviewDoneBtn}
                        onPress={async () => {
                          const now = Date.now();
                          await upsertLocalProject(
                            { ...reviewProject, last_reviewed_at: now, updated_at: now },
                            true
                          );
                          setSelectedReviewProjectId(null);
                          await reloadLocal();
                          void triggerSync();
                        }}
                      >
                        <Text style={styles.reviewDoneText}>✓ 标记已检视</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={{ marginTop: 12 }}>
                      {renderTreeForTasks(
                        tasks.filter((t) => t.project_id === reviewProject.id)
                      )}
                    </View>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* INBOX */}
        {perspective === 'inbox' && (
          <View>
            {tasks.filter((t) => !t.project_id).length === 0 ? (
              <Text style={styles.empty}>收件箱为空，点击右下角 + 快速捕获想法</Text>
            ) : (
              renderTreeForTasks(tasks.filter((t) => !t.project_id))
            )}
          </View>
        )}

        {/* LOGBOOK */}
        {perspective === 'logbook' && (
          <View>
            {completedLogbook.length === 0 ? (
              <Text style={styles.empty}>还没有已完成的任务记录</Text>
            ) : (
              completedLogbook.map((t) => renderFlatRow(t, false))
            )}
          </View>
        )}

        {/* PROJECT */}
        {perspective === 'project' && activeProject && (
          <View>
            <View style={styles.projMetaBar}>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Text style={styles.projMetaChip}>
                  {activeProject.type === 'sequential' ? '顺序解锁' : '平行推进'}
                </Text>
                <Text style={styles.projMetaChip}>
                  {activeProject.status === 'on_hold'
                    ? '暂停搁置'
                    : activeProject.status === 'completed'
                      ? '已完结'
                      : '进行中'}
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.filterToggle,
                  onlyAvailableInProject && styles.filterToggleActive,
                ]}
                onPress={() => setOnlyAvailableInProject((prev) => !prev)}
              >
                <Text
                  style={[
                    styles.filterToggleText,
                    onlyAvailableInProject && styles.filterToggleTextActive,
                  ]}
                >
                  {onlyAvailableInProject ? '仅看可用' : '显示全部'}
                </Text>
              </TouchableOpacity>
            </View>
            {renderTreeForTasks(
              tasks.filter((t) => {
                if (t.project_id !== activeProject.id) return false;
                if (!onlyAvailableInProject) return true;
                return avail.statusByTaskId.get(t.id) === 'available';
              })
            )}
          </View>
        )}
          </>
        )}
      </ScrollView>

      {/* Floating Quick Capture FAB */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => {
          setEditingTask(null);
          setDefaultParentId(null);
          setTaskModalVisible(true);
        }}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      <TaskEditorModal
        visible={taskModalVisible}
        initialTask={editingTask}
        initialTagIds={editingTask ? getTaskTagIds(editingTask.id) : []}
        defaultProjectId={perspective === 'project' ? activeProjectId : null}
        defaultParentId={defaultParentId}
        projects={projects}
        tags={tags}
        onQuickCreateTag={handleQuickCreateTag}
        onClose={() => setTaskModalVisible(false)}
        onSave={(val) => void handleSaveTask(val)}
        onDelete={
          editingTask
            ? () => {
                void softDeleteTaskCascade(editingTask.id)
                  .then(() => reloadLocal())
                  .then(() => triggerSync());
              }
            : undefined
        }
      />

      <ProjectEditorModal
        visible={projectModalVisible}
        project={editingProject}
        onClose={() => setProjectModalVisible(false)}
        onSave={(data) => void handleSaveProject(data)}
        onDelete={
          editingProject
            ? () => {
                void upsertLocalProject(
                  { ...editingProject, is_deleted: 1, updated_at: Date.now() },
                  true
                )
                  .then(() => {
                    setActiveProjectId(null);
                    setPerspective('today');
                    return reloadLocal();
                  })
                  .then(() => triggerSync());
              }
            : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerTitle: { fontSize: 19, fontWeight: '700', color: '#0f172a' },
  headerSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  headerBtns: { flexDirection: 'row', gap: 6 },
  headerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  headerBtnText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  navBar: { maxHeight: 48, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  navBarContent: { paddingHorizontal: 12, alignItems: 'center', gap: 8 },
  navPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  navPillActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  navPillText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  navPillActiveText: { color: '#ffffff' },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  badgeTextActive: { color: '#fb923c' },
  badgeAlert: { color: '#dc2626' },
  badgeWarn: { color: '#d97706' },
  projDot: { width: 8, height: 8, borderRadius: 4 },
  navAddPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
  },
  navAddText: { fontSize: 12, color: '#ea580c', fontWeight: '600' },
  projMetaBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#f8fafc',
  },
  projMetaChip: {
    fontSize: 11,
    color: '#475569',
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  filterToggle: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  filterToggleActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  filterToggleText: { fontSize: 11, color: '#334155', fontWeight: '600' },
  filterToggleTextActive: { color: '#ffffff' },
  list: { flex: 1 },
  empty: { textAlign: 'center', color: '#94a3b8', marginTop: 48, fontSize: 13, paddingHorizontal: 24 },
  noiseBanner: {
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  noiseBannerText: { fontSize: 11, color: '#64748b' },
  sectionBlock: { marginTop: 8 },
  sectionTitleRed: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: '#fef2f2',
  },
  sectionTitleAmber: {
    fontSize: 12,
    fontWeight: '700',
    color: '#b45309',
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: '#fffbeb',
  },
  dayBucket: { borderBottomWidth: 1, borderBottomColor: '#e2e8f0', paddingBottom: 4 },
  dayHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  dayHeaderToday: { color: '#ea580c' },
  dayEmpty: { fontSize: 12, color: '#cbd5e1', paddingHorizontal: 16, paddingBottom: 8 },
  flatRowWrap: { borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 11,
    paddingHorizontal: 14,
    gap: 8,
  },
  collapseBtn: { width: 18, alignItems: 'center', paddingTop: 2 },
  collapsePlaceholder: { width: 18 },
  collapseText: { fontSize: 12, color: '#64748b' },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#94a3b8',
    marginTop: 1,
  },
  checkboxDone: { backgroundColor: '#ea580c', borderColor: '#ea580c' },
  taskBody: { flex: 1 },
  taskTitle: { fontSize: 15, color: '#0f172a' },
  taskTitleDone: { textDecorationLine: 'line-through', color: '#94a3b8' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  metaProj: { fontSize: 11, color: '#64748b', backgroundColor: '#f1f5f9', paddingHorizontal: 5, borderRadius: 4 },
  metaDefer: { fontSize: 11, color: '#4338ca', backgroundColor: '#eef2ff', paddingHorizontal: 5, borderRadius: 4 },
  metaDue: { fontSize: 11, color: '#c2410c', backgroundColor: '#fff7ed', paddingHorizontal: 5, borderRadius: 4 },
  metaOverdue: { fontSize: 11, color: '#b91c1c', backgroundColor: '#fee2e2', paddingHorizontal: 5, borderRadius: 4, fontWeight: '600' },
  metaRepeat: { fontSize: 11, color: '#047857', backgroundColor: '#ecfdf5', paddingHorizontal: 5, borderRadius: 4 },
  metaSeq: { fontSize: 11, color: '#7e22ce', backgroundColor: '#faf5ff', paddingHorizontal: 5, borderRadius: 4 },
  metaTag: { fontSize: 11, color: '#475569', backgroundColor: '#f1f5f9', paddingHorizontal: 5, borderRadius: 4 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniAction: { fontSize: 12, color: '#64748b', paddingHorizontal: 3 },
  rescheduleBtn: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
  },
  rescheduleBtnText: { fontSize: 11, color: '#475569', fontWeight: '600' },
  rescheduleBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 14,
    paddingBottom: 10,
    backgroundColor: '#f8fafc',
    paddingTop: 6,
  },
  resChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#eef2ff',
  },
  resChipText: { fontSize: 11, color: '#4338ca', fontWeight: '600' },
  resChipDue: { backgroundColor: '#fee2e2' },
  resChipDueText: { fontSize: 11, color: '#b91c1c', fontWeight: '600' },
  star: { fontSize: 18, color: '#cbd5e1' },
  starActive: { color: '#f59e0b' },
  reviewCard: {
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 14,
    padding: 14,
    backgroundColor: '#fffbeb',
  },
  reviewProjTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  reviewProjSub: { fontSize: 12, color: '#64748b', marginTop: 4 },
  reviewActionRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  reviewPauseBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    alignItems: 'center',
  },
  reviewPauseText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  reviewDoneBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#d97706',
    alignItems: 'center',
  },
  reviewDoneText: { fontSize: 13, fontWeight: '700', color: '#ffffff' },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#ea580c',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  fabText: { color: '#ffffff', fontSize: 28, fontWeight: '400', marginTop: -2 },
  searchBarWrap: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  searchInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
  },
});

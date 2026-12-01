import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Star,
  CalendarClock,
  CalendarX2,
  Repeat,
  ArrowUp,
  ArrowDown,
  Plus,
  Pencil,
  ListOrdered,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { useVesta } from '@/store/VestaContext';
import { compareOrderVal } from '@/lib/order';
import { formatShortDate, isOverdueDueDate } from '@/lib/dateUtils';
import { formatRepeatRule } from '@/lib/repeat';
import { TaskEditor, type TaskFormValue } from './TaskEditor';
import type { Task } from '@/types/models';

interface TaskTreeProps {
  tasks: Task[];
  defaultProjectId?: string | null;
  showCompleted?: boolean;
  emptyText?: string;
}

export const TaskTree: React.FC<TaskTreeProps> = ({
  tasks,
  defaultProjectId = null,
  showCompleted = true,
  emptyText = '暂无任务',
}) => {
  const {
    tags,
    getTaskTagIds,
    createTask,
    updateTask,
    deleteTask,
    toggleTaskStatus,
    moveTaskRelative,
  } = useVesta();

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [addingSubtaskFor, setAddingSubtaskFor] = useState<string | null>(null);

  const tagById = useMemo(() => new Map(tags.map((g) => [g.id, g])), [tags]);

  const filteredTasks = useMemo(
    () => (showCompleted ? tasks : tasks.filter((t) => t.status === 0)),
    [tasks, showCompleted]
  );

  const childrenMap = useMemo(() => {
    const map = new Map<string | null, Task[]>();
    const validIds = new Set(filteredTasks.map((t) => t.id));
    for (const t of filteredTasks) {
      const parentKey = t.parent_id && validIds.has(t.parent_id) ? t.parent_id : null;
      const list = map.get(parentKey) ?? [];
      list.push(t);
      map.set(parentKey, list);
    }
    for (const [key, list] of map.entries()) {
      list.sort((a, b) => a.status - b.status || compareOrderVal(a, b));
      map.set(key, list);
    }
    return map;
  }, [filteredTasks]);

  const renderNodes = (parentId: string | null, depth: number): React.ReactNode => {
    const siblings = childrenMap.get(parentId) ?? [];
    if (siblings.length === 0) return null;
    const siblingIds = siblings.map((s) => s.id);

    return siblings.map((task, idx) => {
      const kids = childrenMap.get(task.id) ?? [];
      const hasKids = kids.length > 0;
      const isCollapsed = !!collapsed[task.id];
      const isCompleted = task.status === 1;
      const overdue = !isCompleted && isOverdueDueDate(task.due_date);
      const taskTagIds = getTaskTagIds(task.id);
      const isEditing = editingTaskId === task.id;

      if (isEditing) {
        return (
          <div key={task.id} style={{ marginLeft: depth * 22 }} className="my-2">
            <TaskEditor
              initialTask={task}
              initialTagIds={taskTagIds}
              onSubmit={(val: TaskFormValue) => {
                updateTask(
                  task.id,
                  {
                    content: val.content,
                    description: val.description,
                    project_id: val.project_id,
                    type: val.type,
                    flagged: val.flagged,
                    defer_date: val.defer_date,
                    due_date: val.due_date,
                    repeat_rule: val.repeat_rule,
                  },
                  val.tagIds
                );
                setEditingTaskId(null);
              }}
              onCancel={() => setEditingTaskId(null)}
              onDelete={() => {
                deleteTask(task.id);
                setEditingTaskId(null);
              }}
            />
          </div>
        );
      }

      return (
        <div key={task.id}>
          <div
            style={{ paddingLeft: depth * 22 }}
            className="flex items-start justify-between gap-2 py-2 border-b border-border/60 group hover:bg-muted/30 rounded-md px-1.5 transition-colors"
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() =>
                  setCollapsed((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                }
                className={`mt-0.5 w-4 h-4 flex items-center justify-center text-muted-foreground ${
                  hasKids ? 'visible' : 'invisible'
                }`}
              >
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              <div className="mt-0.5">
                <Checkbox
                  checked={isCompleted}
                  onCheckedChange={() => toggleTaskStatus(task.id)}
                />
              </div>

              <div className="min-w-0 flex-1">
                <div
                  onClick={() => setEditingTaskId(task.id)}
                  className={`text-sm cursor-pointer break-words ${
                    isCompleted ? 'line-through text-muted-foreground' : 'text-foreground'
                  }`}
                >
                  {task.content}
                </div>

                {task.description ? (
                  <div className="text-xs text-muted-foreground truncate mt-0.5">
                    {task.description}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  {task.defer_date && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                      <CalendarClock className="h-3 w-3" />
                      开始 {formatShortDate(task.defer_date)}
                    </span>
                  )}
                  {task.due_date && (
                    <span
                      className={`inline-flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded ${
                        overdue
                          ? 'bg-red-100 text-red-700 font-medium'
                          : 'bg-orange-50 text-orange-700'
                      }`}
                    >
                      <CalendarX2 className="h-3 w-3" />
                      {overdue ? '已逾期 ' : '死线 '}
                      {formatShortDate(task.due_date)}
                    </span>
                  )}
                  {task.repeat_rule && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                      <Repeat className="h-3 w-3" />
                      {formatRepeatRule(task.repeat_rule)}
                    </span>
                  )}
                  {task.type === 'sequential' && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">
                      <ListOrdered className="h-3 w-3" />
                      顺序子步骤
                    </span>
                  )}
                  {taskTagIds.map((tid) => {
                    const tag = tagById.get(tid);
                    if (!tag) return null;
                    return (
                      <span
                        key={tid}
                        className="text-[11px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground"
                      >
                        #{tag.name}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Hover action toolbar */}
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setAddingSubtaskFor((prev) => (prev === task.id ? null : task.id))}
                className="p-1 rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-foreground"
                title="添加子步骤"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveTaskRelative(task.id, 'up', siblingIds)}
                className="p-1 rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted disabled:opacity-20"
                title="上移"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === siblings.length - 1}
                onClick={() => moveTaskRelative(task.id, 'down', siblingIds)}
                className="p-1 rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted disabled:opacity-20"
                title="下移"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setEditingTaskId(task.id)}
                className="p-1 rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-foreground"
                title="编辑"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateTask(task.id, { flagged: task.flagged ? 0 : 1 })}
                className={`p-1 rounded transition-colors ${
                  task.flagged
                    ? 'text-amber-500'
                    : 'text-muted-foreground/40 opacity-0 group-hover:opacity-100 hover:text-amber-500'
                }`}
                title={task.flagged ? '取消星标' : '标记星标'}
              >
                <Star className="h-4 w-4" fill={task.flagged ? 'currentColor' : 'none'} />
              </button>
            </div>
          </div>

          {addingSubtaskFor === task.id && (
            <div style={{ marginLeft: (depth + 1) * 22 }} className="my-2">
              <TaskEditor
                defaultProjectId={task.project_id ?? defaultProjectId}
                defaultParentId={task.id}
                submitLabel="添加子步骤"
                onSubmit={(val) => {
                  createTask(val);
                  setAddingSubtaskFor(null);
                  setCollapsed((prev) => ({ ...prev, [task.id]: false }));
                }}
                onCancel={() => setAddingSubtaskFor(null)}
              />
            </div>
          )}

          {hasKids && !isCollapsed && renderNodes(task.id, depth + 1)}
        </div>
      );
    });
  };

  if (filteredTasks.length === 0) {
    return <div className="text-center py-10 text-sm text-muted-foreground">{emptyText}</div>;
  }

  return <div className="flex flex-col">{renderNodes(null, 0)}</div>;
};

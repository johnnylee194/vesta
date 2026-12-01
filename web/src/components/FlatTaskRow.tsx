import React, { useMemo, useState } from 'react';
import { Star, CalendarClock, CalendarX2, Repeat, GripVertical } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { useVesta } from '@/store/VestaContext';
import { formatShortDate, isOverdueDueDate } from '@/lib/dateUtils';
import { formatRepeatRule } from '@/lib/repeat';
import { TaskEditor, type TaskFormValue } from './TaskEditor';
import type { Task } from '@/types/models';

interface FlatTaskRowProps {
  task: Task;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent<HTMLDivElement>, task: Task) => void;
  extraActions?: React.ReactNode;
}

export const FlatTaskRow: React.FC<FlatTaskRowProps> = ({
  task,
  draggable = false,
  onDragStart,
  extraActions,
}) => {
  const {
    projects,
    tags,
    getTaskTagIds,
    toggleTaskStatus,
    updateTask,
    deleteTask,
  } = useVesta();

  const [editing, setEditing] = useState(false);

  const project = useMemo(
    () => projects.find((p) => p.id === task.project_id) ?? null,
    [projects, task.project_id]
  );
  const tagById = useMemo(() => new Map(tags.map((g) => [g.id, g])), [tags]);
  const taskTagIds = getTaskTagIds(task.id);
  const isCompleted = task.status === 1;
  const overdue = !isCompleted && isOverdueDueDate(task.due_date);

  if (editing) {
    return (
      <div className="my-2">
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
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
          onDelete={() => {
            deleteTask(task.id);
            setEditing(false);
          }}
        />
      </div>
    );
  }

  return (
    <div
      draggable={draggable}
      onDragStart={(e) => onDragStart?.(e, task)}
      className={`flex items-start justify-between gap-2 py-2.5 px-2 border-b border-border/60 rounded-md group hover:bg-muted/40 transition-colors ${
        draggable ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        {draggable && (
          <GripVertical className="h-4 w-4 mt-0.5 text-muted-foreground/40 group-hover:text-muted-foreground shrink-0" />
        )}
        <div className="mt-0.5">
          <Checkbox
            checked={isCompleted}
            onCheckedChange={() => toggleTaskStatus(task.id)}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div
            onClick={() => setEditing(true)}
            className={`text-sm cursor-pointer break-words ${
              isCompleted ? 'line-through text-muted-foreground' : 'text-foreground'
            }`}
          >
            {task.content}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            {project ? (
              <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: project.color || '#ea580c' }}
                />
                {project.name}
              </span>
            ) : (
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-muted/60 text-muted-foreground">
                收件箱
              </span>
            )}

            {task.defer_date && (
              <span className="inline-flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                <CalendarClock className="h-3 w-3" />
                计划 {formatShortDate(task.defer_date)}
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

            {taskTagIds.map((tid) => {
              const tag = tagById.get(tid);
              return tag ? (
                <span
                  key={tid}
                  className="text-[11px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground"
                >
                  #{tag.name}
                </span>
              ) : null;
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {extraActions}
        <button
          type="button"
          onClick={() => updateTask(task.id, { flagged: task.flagged ? 0 : 1 })}
          className={`p-1 rounded transition-colors ${
            task.flagged
              ? 'text-amber-500'
              : 'text-muted-foreground/40 opacity-0 group-hover:opacity-100 hover:text-amber-500'
          }`}
          title={task.flagged ? '取消星标' : '送入今日聚焦（标星）'}
        >
          <Star className="h-4 w-4" fill={task.flagged ? 'currentColor' : 'none'} />
        </button>
      </div>
    </div>
  );
};

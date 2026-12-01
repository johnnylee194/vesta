import React, { useMemo, useState } from 'react';
import { CalendarRange, CalendarX2, Plus, ArrowRight } from 'lucide-react';
import { useVesta } from '@/store/VestaContext';
import { computeAvailability } from '@/lib/availability';
import { atDayOffsetMs, nextMondayMs } from '@/lib/dateUtils';
import { FlatTaskRow } from '@/components/FlatTaskRow';
import { TaskEditor } from '@/components/TaskEditor';
import type { Task } from '@/types/models';

export const UpcomingView: React.FC = () => {
  const { projects, tasks, createTask, updateTask } = useVesta();
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverDateKey, setDragOverDateKey] = useState<string | null>(null);
  const [addingForDateKey, setAddingForDateKey] = useState<string | null>(null);

  const avail = useMemo(() => computeAvailability(projects, tasks), [projects, tasks]);

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, task: Task) => {
    setDraggedTaskId(task.id);
    e.dataTransfer.setData('text/plain', task.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnDay = (
    e: React.DragEvent<HTMLElement>,
    dayStartMs: number
  ) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDraggedTaskId(null);
    setDragOverDateKey(null);
    if (!taskId) return;

    // No-anxiety default: dragging updates `defer_date` (planned start).
    // Holding Shift while dropping adjusts hard `due_date` instead.
    if (e.shiftKey) {
      const targetDue = dayStartMs + 18 * 3600000;
      updateTask(taskId, { due_date: targetDue });
    } else {
      const targetDefer = dayStartMs + 9 * 3600000;
      updateTask(taskId, { defer_date: targetDefer });
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-4">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-2.5">
          <CalendarRange className="h-6 w-6 text-purple-500" />
          <div>
            <h1 className="text-2xl font-bold">日程预测</h1>
            <p className="text-xs text-muted-foreground">
              拖拽卡片到任意日期即可无焦虑重排「计划开始日」；按住 Shift 拖拽可修改「硬性死线」
            </p>
          </div>
        </div>
      </div>

      {/* Overdue hard deadlines only */}
      {avail.overdueHardTasks.length > 0 && (
        <section className="mb-6 rounded-xl border border-red-200 bg-red-50/30 p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-red-700">
              <CalendarX2 className="h-4 w-4" />
              <span>已逾期硬性死线（{avail.overdueHardTasks.length}）</span>
            </div>
          </div>
          <div className="bg-background rounded-lg px-2 border border-red-100">
            {avail.overdueHardTasks.map((task) => (
              <FlatTaskRow
                key={task.id}
                task={task}
                draggable
                onDragStart={handleDragStart}
                extraActions={
                  <button
                    type="button"
                    onClick={() => updateTask(task.id, { due_date: atDayOffsetMs(0, 18) })}
                    className="text-[11px] px-2 py-0.5 rounded bg-red-50 text-red-700 hover:bg-red-100 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    移至今天
                  </button>
                }
              />
            ))}
          </div>
        </section>
      )}

      {/* 14-day timeline */}
      <div className="space-y-4">
        {avail.upcomingDays.map((bucket) => {
          const isDropTarget = dragOverDateKey === bucket.dateKey;
          return (
            <section
              key={bucket.dateKey}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverDateKey !== bucket.dateKey) {
                  setDragOverDateKey(bucket.dateKey);
                }
              }}
              onDragLeave={() => {
                if (dragOverDateKey === bucket.dateKey) {
                  setDragOverDateKey(null);
                }
              }}
              onDrop={(e) => handleDropOnDay(e, bucket.dayStartMs)}
              className={`rounded-xl border p-3 transition-colors ${
                isDropTarget
                  ? 'border-purple-400 bg-purple-50/50 ring-2 ring-purple-200'
                  : bucket.isToday
                    ? 'border-orange-200 bg-orange-50/15'
                    : 'bg-card'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5 px-1">
                <div className="flex items-center gap-2">
                  <h2
                    className={`text-sm font-semibold ${
                      bucket.isToday ? 'text-orange-600' : 'text-foreground'
                    }`}
                  >
                    {bucket.label}
                  </h2>
                  {bucket.tasks.length > 0 && (
                    <span className="text-[11px] text-muted-foreground">
                      {bucket.tasks.length} 项
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setAddingForDateKey((prev) => (prev === bucket.dateKey ? null : bucket.dateKey))
                  }
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded hover:bg-muted"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>排期</span>
                </button>
              </div>

              {bucket.tasks.length === 0 ? (
                <div className="text-xs text-muted-foreground/60 px-1 py-1.5">
                  {isDropTarget ? '松手将任务计划开始日排到此天' : '暂无排期（可拖入任务卡片）'}
                </div>
              ) : (
                <div>
                  {bucket.tasks.map((task) => (
                    <FlatTaskRow
                      key={task.id}
                      task={task}
                      draggable
                      onDragStart={handleDragStart}
                      extraActions={
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => updateTask(task.id, { defer_date: atDayOffsetMs(1, 9) })}
                            className="inline-flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded bg-muted hover:bg-indigo-50 hover:text-indigo-700 text-muted-foreground"
                            title="推迟计划开始日至明天"
                          >
                            <ArrowRight className="h-3 w-3" />
                            明天
                          </button>
                          <button
                            type="button"
                            onClick={() => updateTask(task.id, { defer_date: nextMondayMs(9) })}
                            className="text-[11px] px-1.5 py-0.5 rounded bg-muted hover:bg-indigo-50 hover:text-indigo-700 text-muted-foreground"
                            title="推迟计划开始日至下周一"
                          >
                            下周
                          </button>
                        </div>
                      }
                    />
                  ))}
                </div>
              )}

              {addingForDateKey === bucket.dateKey && (
                <div className="mt-2">
                  <TaskEditor
                    defaultProjectId={null}
                    submitLabel={`排入 ${bucket.label}`}
                    onSubmit={(val) => {
                      createTask({
                        ...val,
                        defer_date: val.defer_date ?? bucket.dayStartMs + 9 * 3600000,
                      });
                      setAddingForDateKey(null);
                    }}
                    onCancel={() => setAddingForDateKey(null)}
                  />
                </div>
              )}
            </section>
          );
        })}

        {avail.upcomingLaterTasks.length > 0 && (
          <section className="rounded-xl border bg-muted/20 p-3">
            <h2 className="text-sm font-semibold text-muted-foreground mb-2 px-1">
              更远未来（{avail.upcomingLaterTasks.length}）
            </h2>
            <div className="bg-background rounded-lg px-2 border">
              {avail.upcomingLaterTasks.map((task) => (
                <FlatTaskRow
                  key={task.id}
                  task={task}
                  draggable
                  onDragStart={handleDragStart}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

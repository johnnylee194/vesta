import React, { useMemo } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useVesta } from '@/store/VestaContext';
import { formatShortDate } from '@/lib/dateUtils';
import { toLocalDateKey } from '@/lib/availability';
import type { Project, Task } from '@/types/models';

export const LogbookView: React.FC = () => {
  const { projects, tasks, toggleTaskStatus } = useVesta();

  const projectById = useMemo(
    () => new Map<string, Project>(projects.map((p) => [p.id, p])),
    [projects]
  );

  const groupedByDate = useMemo(() => {
    const completed = tasks
      .filter((t) => t.status === 1)
      .sort((a, b) => (b.completed_at ?? b.updated_at) - (a.completed_at ?? a.updated_at));

    const map = new Map<string, { label: string; tasks: Task[] }>();
    for (const t of completed) {
      const ts = t.completed_at ?? t.updated_at;
      const key = toLocalDateKey(ts);
      const entry = map.get(key) ?? { label: formatShortDate(ts), tasks: [] };
      entry.tasks.push(t);
      map.set(key, entry);
    }
    return Array.from(map.entries());
  }, [tasks]);

  const totalCompleted = useMemo(() => tasks.filter((t) => t.status === 1).length, [tasks]);

  return (
    <div className="max-w-2xl mx-auto py-4">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          <div>
            <h1 className="text-2xl font-bold">已完成日志</h1>
            <p className="text-xs text-muted-foreground">
              按完成日期倒序记录你的每一步推进，支持误触一键恢复
            </p>
          </div>
        </div>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
          累计 {totalCompleted} 项
        </span>
      </div>

      {groupedByDate.length === 0 ? (
        <div className="text-center py-12 border rounded-xl bg-muted/20 text-sm text-muted-foreground">
          还没有已完成的任务记录
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByDate.map(([key, group]) => (
            <section key={key}>
              <h2 className="text-xs font-semibold text-muted-foreground mb-2 px-1">
                {group.label}（{group.tasks.length}）
              </h2>
              <div className="rounded-xl border bg-card divide-y">
                {group.tasks.map((task) => {
                  const proj = task.project_id ? projectById.get(task.project_id) : null;
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 group"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm line-through text-muted-foreground truncate">
                          {task.content}
                        </div>
                        <div className="text-[11px] text-muted-foreground/80 mt-0.5">
                          {proj ? proj.name : '收件箱'}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => toggleTaskStatus(task.id)}
                      >
                        <RotateCcw className="h-3 w-3" />
                        恢复
                      </Button>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

import React, { useMemo } from 'react';
import { Zap, ShieldCheck } from 'lucide-react';
import { useVesta } from '@/store/VestaContext';
import { computeAvailability } from '@/lib/availability';
import { FlatTaskRow } from '@/components/FlatTaskRow';
import type { Project, Task } from '@/types/models';

export const AvailableView: React.FC = () => {
  const { projects, tasks } = useVesta();

  const avail = useMemo(() => computeAvailability(projects, tasks), [projects, tasks]);

  const grouped = useMemo(() => {
    const projMap = new Map<string, Project>(projects.map((p) => [p.id, p]));
    const map = new Map<string, { project: Project | null; tasks: Task[] }>();

    for (const t of avail.availableTasks) {
      const key = t.project_id ?? '__INBOX__';
      const entry = map.get(key) ?? {
        project: t.project_id ? projMap.get(t.project_id) ?? null : null,
        tasks: [],
      };
      entry.tasks.push(t);
      map.set(key, entry);
    }

    return Array.from(map.values());
  }, [avail.availableTasks, projects]);

  return (
    <div className="max-w-2xl mx-auto py-4">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="flex items-center gap-2.5">
          <Zap className="h-6 w-6 text-emerald-500" />
          <div>
            <h1 className="text-2xl font-bold">可用行动池</h1>
            <p className="text-xs text-muted-foreground">
              仅暴露此时此地可动手的下一步叶节点行动（点亮星标即可送入今日聚焦）
            </p>
          </div>
        </div>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 shrink-0">
          {avail.availableTasks.length} 项可用
        </span>
      </div>

      {avail.hiddenNoiseCount > 0 && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 border rounded-lg px-3 py-2 mb-5">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            状态机已为你静默屏蔽 <strong>{avail.hiddenNoiseCount}</strong> 项未到开始日、前置步骤阻塞或已搁置项目的噪音任务。
          </span>
        </div>
      )}

      {grouped.length === 0 ? (
        <div className="text-center py-12 border rounded-xl bg-muted/20">
          <p className="text-muted-foreground">当前没有可执行行动</p>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => (
            <section key={group.project?.id ?? '__INBOX__'}>
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground mb-2 px-1">
                {group.project ? (
                  <>
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: group.project.color || '#ea580c' }}
                    />
                    <span>{group.project.name}</span>
                    {group.project.type === 'sequential' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-normal">
                        顺序项目 · 仅露当前步
                      </span>
                    )}
                  </>
                ) : (
                  <span>收件箱</span>
                )}
              </div>
              <div className="rounded-xl border bg-card px-2">
                {group.tasks.map((task) => (
                  <FlatTaskRow key={task.id} task={task} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

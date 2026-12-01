import React, { useMemo, useState } from 'react';
import { Flame, Plus, CalendarX2, Star } from 'lucide-react';
import { useVesta } from '@/store/VestaContext';
import { computeAvailability } from '@/lib/availability';
import { FlatTaskRow } from '@/components/FlatTaskRow';
import { TaskEditor } from '@/components/TaskEditor';

export const TodayView: React.FC = () => {
  const { projects, tasks, createTask } = useVesta();
  const [isAdding, setIsAdding] = useState(false);

  const avail = useMemo(() => computeAvailability(projects, tasks), [projects, tasks]);

  return (
    <div className="max-w-2xl mx-auto py-4">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2.5">
          <Flame className="h-6 w-6 text-orange-500" />
          <div>
            <h1 className="text-2xl font-bold">今日聚焦</h1>
            <p className="text-xs text-muted-foreground">
              自动汇总今日硬性死线与手动星标（Flagged）的可用行动
            </p>
          </div>
        </div>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-orange-50 text-orange-700">
          {avail.todayCount} 项聚焦
        </span>
      </div>

      {avail.todayCount === 0 ? (
        <div className="text-center py-12 border rounded-xl bg-muted/20 mb-4">
          <p className="text-muted-foreground font-medium">圣火台已清空</p>
          <p className="text-xs text-muted-foreground mt-1">
            今日暂无必须截止的死线或标星任务，可前往「可用行动池」挑选下一步行动
          </p>
        </div>
      ) : (
        <div className="space-y-6 mb-4">
          {avail.todayHardTasks.length > 0 && (
            <section>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-red-600 mb-2 px-1">
                <CalendarX2 className="h-3.5 w-3.5" />
                <span>硬性死线（逾期 / 今日截止 · {avail.todayHardTasks.length}）</span>
              </div>
              <div className="rounded-xl border border-red-100 bg-red-50/20 px-2">
                {avail.todayHardTasks.map((task) => (
                  <FlatTaskRow key={task.id} task={task} />
                ))}
              </div>
            </section>
          )}

          {avail.todayFlaggedTasks.length > 0 && (
            <section>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 mb-2 px-1">
                <Star className="h-3.5 w-3.5" fill="currentColor" />
                <span>星标聚焦（{avail.todayFlaggedTasks.length}）</span>
              </div>
              <div className="rounded-xl border bg-card px-2">
                {avail.todayFlaggedTasks.map((task) => (
                  <FlatTaskRow key={task.id} task={task} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {!isAdding ? (
        <button
          onClick={() => setIsAdding(true)}
          className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground group py-2"
        >
          <span className="flex items-center justify-center w-5 h-5 rounded-full text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
            <Plus className="h-4 w-4" />
          </span>
          添加今日星标行动
        </button>
      ) : (
        <TaskEditor
          initialTask={null}
          defaultProjectId={null}
          submitLabel="加入今日聚焦"
          onSubmit={(val) => {
            createTask({ ...val, flagged: 1 });
            setIsAdding(false);
          }}
          onCancel={() => setIsAdding(false)}
        />
      )}
    </div>
  );
};

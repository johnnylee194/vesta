import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useVesta } from '@/store/VestaContext';
import { TaskTree } from '@/components/TaskTree';
import { TaskEditor } from '@/components/TaskEditor';

export const Inbox: React.FC = () => {
  const { tasks, createTask, syncError } = useVesta();
  const [isAdding, setIsAdding] = useState(false);

  const inboxTasks = useMemo(
    () => tasks.filter((t) => !t.project_id),
    [tasks]
  );

  return (
    <div className="max-w-2xl mx-auto py-4">
      <div className="flex items-baseline justify-between mb-6">
        <h1 className="text-2xl font-bold">收件箱</h1>
        <span className="text-xs text-muted-foreground">
          {inboxTasks.filter((t) => t.status === 0).length} 项待整理
        </span>
      </div>

      {syncError && (
        <div className="text-red-600 text-sm mb-4 p-3 bg-red-50 border border-red-200 rounded-md">
          同步异常：{syncError}
        </div>
      )}

      <div className="mb-4">
        <TaskTree
          tasks={inboxTasks}
          defaultProjectId={null}
          emptyText="收件箱已清空，随时捕获灵光一现的想法"
        />
      </div>

      {!isAdding ? (
        <button
          onClick={() => setIsAdding(true)}
          className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground group py-2"
        >
          <span className="flex items-center justify-center w-5 h-5 rounded-full text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
            <Plus className="h-4 w-4" />
          </span>
          添加任务
        </button>
      ) : (
        <TaskEditor
          defaultProjectId={null}
          onSubmit={(val) => {
            createTask(val);
            setIsAdding(false);
          }}
          onCancel={() => setIsAdding(false)}
        />
      )}
    </div>
  );
};

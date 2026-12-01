import React from 'react';
import { Checkbox } from './ui/checkbox';
import { Star } from 'lucide-react';
import type { Task } from '@/types/models';

interface TaskItemProps {
  task: Task;
  onToggle?: (id: string) => void;
  onToggleFlag?: (id: string, flagged: number) => void;
}

export const TaskItem: React.FC<TaskItemProps> = ({ task, onToggle, onToggleFlag }) => {
  const isCompleted = task.status === 1;

  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b group">
      <div className="flex items-center gap-3 min-w-0">
        <Checkbox
          checked={isCompleted}
          onCheckedChange={() => onToggle?.(task.id)}
        />
        <span
          className={`text-sm truncate ${
            isCompleted ? 'line-through text-muted-foreground' : 'text-foreground'
          }`}
        >
          {task.content}
        </span>
      </div>

      {onToggleFlag && (
        <button
          type="button"
          onClick={() => onToggleFlag(task.id, task.flagged ? 0 : 1)}
          className={`p-1 rounded transition-colors ${
            task.flagged
              ? 'text-amber-500'
              : 'text-muted-foreground/40 opacity-0 group-hover:opacity-100 hover:text-amber-500'
          }`}
          title={task.flagged ? '取消星标' : '标记星标'}
        >
          <Star className="h-4 w-4" fill={task.flagged ? 'currentColor' : 'none'} />
        </button>
      )}
    </div>
  );
};

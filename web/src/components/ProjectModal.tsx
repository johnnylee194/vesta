import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ActionMode, Project, ProjectStatus } from '@/types/models';

const PROJECT_COLORS = [
  '#ea580c',
  '#ef4444',
  '#f59e0b',
  '#10b981',
  '#0ea5e9',
  '#6366f1',
  '#a855f7',
  '#64748b',
];

interface ProjectModalProps {
  open: boolean;
  project?: Project | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    color: string;
    type: ActionMode;
    status: ProjectStatus;
    review_interval: number | null;
  }) => void;
  onDelete?: () => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  open,
  project,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [color, setColor] = useState('#ea580c');
  const [type, setType] = useState<ActionMode>('parallel');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [reviewInterval, setReviewInterval] = useState<string>('7');

  useEffect(() => {
    if (open) {
      setName(project?.name ?? '');
      setColor(project?.color ?? '#ea580c');
      setType(project?.type ?? 'parallel');
      setStatus(project?.status ?? 'active');
      setReviewInterval(
        project?.review_interval === null ? '' : String(project?.review_interval ?? 7)
      );
    }
  }, [open, project]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedInterval = reviewInterval.trim() ? Math.max(1, Number(reviewInterval) || 7) : null;
    onSave({
      name: name.trim(),
      color,
      type,
      status,
      review_interval: parsedInterval,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="w-full max-w-md rounded-xl border bg-background p-5 shadow-lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold">{project ? '编辑项目' : '新建项目'}</h2>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="project-name">项目名称</Label>
            <Input
              id="project-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：独立开发 Vesta"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label>项目颜色</Label>
            <div className="flex items-center gap-2">
              {PROJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-6 h-6 rounded-full transition-transform ${
                    color === c ? 'ring-2 ring-offset-2 ring-foreground scale-110' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>执行模式</Label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setType('parallel')}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  type === 'parallel' ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted'
                }`}
              >
                <div>平行推进（Parallel）</div>
                <div className="text-[11px] text-muted-foreground font-normal mt-0.5">
                  所有未推迟任务均可同时动手
                </div>
              </button>
              <button
                type="button"
                onClick={() => setType('sequential')}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  type === 'sequential' ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted'
                }`}
              >
                <div>顺序解锁（Sequential）</div>
                <div className="text-[11px] text-muted-foreground font-normal mt-0.5">
                  仅暴露排在第一位的下一步行动
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>项目状态</Label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full h-9 rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="active">进行中</option>
                <option value="on_hold">暂停搁置</option>
                <option value="completed">已完结</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>定期检视周期</Label>
              <select
                value={reviewInterval}
                onChange={(e) => setReviewInterval(e.target.value)}
                className="w-full h-9 rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="7">每 7 天</option>
                <option value="14">每 14 天</option>
                <option value="30">每 30 天</option>
                <option value="">不参与检视</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div>
              {project && onDelete && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:text-red-700"
                  onClick={() => {
                    onDelete();
                    onClose();
                  }}
                >
                  删除项目
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                取消
              </Button>
              <Button type="submit" size="sm" disabled={!name.trim()}>
                {project ? '保存设置' : '创建项目'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

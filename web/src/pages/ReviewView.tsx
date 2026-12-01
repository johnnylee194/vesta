import React, { useMemo, useState } from 'react';
import { RotateCw, CheckCircle2, PauseCircle, PlayCircle, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useVesta } from '@/store/VestaContext';
import { computeAvailability, getNextReviewAt } from '@/lib/availability';
import { formatShortDate } from '@/lib/dateUtils';
import { TaskTree } from '@/components/TaskTree';
import { TaskEditor } from '@/components/TaskEditor';

export const ReviewView: React.FC = () => {
  const { projects, tasks, createTask, updateProject } = useVesta();
  const [showAll, setShowAll] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const avail = useMemo(() => computeAvailability(projects, tasks), [projects, tasks]);

  const queueProjects = useMemo(() => {
    if (showAll) {
      return projects.filter((p) => p.status !== 'completed');
    }
    return avail.dueReviewProjects;
  }, [showAll, projects, avail.dueReviewProjects]);

  const currentProject = useMemo(() => {
    if (queueProjects.length === 0) return null;
    if (selectedProjectId) {
      const found = queueProjects.find((p) => p.id === selectedProjectId);
      if (found) return found;
    }
    return queueProjects[0];
  }, [queueProjects, selectedProjectId]);

  const currentProjectTasks = useMemo(() => {
    if (!currentProject) return [];
    return tasks.filter((t) => t.project_id === currentProject.id);
  }, [tasks, currentProject]);

  const handleMarkReviewed = () => {
    if (!currentProject) return;
    const now = Date.now();
    const currentIdx = queueProjects.findIndex((p) => p.id === currentProject.id);
    const nextCandidate = queueProjects[currentIdx + 1] ?? queueProjects[0] ?? null;
    updateProject(currentProject.id, { last_reviewed_at: now });
    setSelectedProjectId(nextCandidate && nextCandidate.id !== currentProject.id ? nextCandidate.id : null);
  };

  return (
    <div className="max-w-4xl mx-auto py-4">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="flex items-center gap-2.5">
          <RotateCw className="h-6 w-6 text-amber-600" />
          <div>
            <h1 className="text-2xl font-bold">定期检视</h1>
            <p className="text-xs text-muted-foreground">
              周期性盘点项目进度、清理僵尸任务或暂停搁置低优先级项目，保持系统长期可信
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="h-8 text-xs"
          onClick={() => setShowAll((prev) => !prev)}
        >
          {showAll ? `仅看到期 (${avail.dueReviewProjects.length})` : `查看全部项目 (${projects.filter((p) => p.status !== 'completed').length})`}
        </Button>
      </div>

      {queueProjects.length === 0 ? (
        <div className="text-center py-14 border rounded-xl bg-muted/20">
          <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto mb-3" />
          <p className="font-medium text-foreground">所有项目均已完成检视</p>
          <p className="text-xs text-muted-foreground mt-1">
            当前没有到期的待检视项目，你的工作台秩序井然
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Left: Review Queue */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-muted-foreground px-1 mb-2">
              {showAll ? '全部活跃与搁置项目' : `待检视队列 (${queueProjects.length})`}
            </div>
            {queueProjects.map((proj) => {
              const active = currentProject?.id === proj.id;
              const nextAt = getNextReviewAt(proj);
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => {
                    setSelectedProjectId(proj.id);
                    setIsAdding(false);
                  }}
                  className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors ${
                    active
                      ? 'border-amber-400 bg-amber-50/40'
                      : 'bg-card hover:bg-muted/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: proj.color || '#ea580c' }}
                      />
                      <span className="text-sm font-medium truncate">{proj.name}</span>
                    </div>
                    {proj.status === 'on_hold' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 shrink-0">
                        搁置
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">
                    {proj.review_interval
                      ? `每 ${proj.review_interval} 天 · 下次 ${nextAt ? formatShortDate(nextAt) : '立即'}`
                      : '未设定检视周期'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Active Review Workspace */}
          {currentProject && (
            <div className="md:col-span-2 rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: currentProject.color || '#ea580c' }}
                    />
                    <h2 className="text-lg font-bold">{currentProject.name}</h2>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    上次检视：{currentProject.last_reviewed_at ? formatShortDate(currentProject.last_reviewed_at) : '从未'} · 模式：{currentProject.type === 'sequential' ? '顺序推进' : '平行推进'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs gap-1"
                    onClick={() =>
                      updateProject(currentProject.id, {
                        status: currentProject.status === 'on_hold' ? 'active' : 'on_hold',
                      })
                    }
                  >
                    {currentProject.status === 'on_hold' ? (
                      <>
                        <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                        恢复进行
                      </>
                    ) : (
                      <>
                        <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                        暂停搁置
                      </>
                    )}
                  </Button>

                  <Button
                    size="sm"
                    className="h-8 text-xs gap-1 bg-amber-600 hover:bg-amber-700"
                    onClick={handleMarkReviewed}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    标记已检视
                  </Button>
                </div>
              </div>

              <TaskTree
                tasks={currentProjectTasks}
                defaultProjectId={currentProject.id}
                emptyText="此项目下已无剩余任务，可考虑将其标记为「已完结」或补充下一步行动"
              />

              <div className="mt-3">
                {!isAdding ? (
                  <button
                    onClick={() => setIsAdding(true)}
                    className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground py-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    为此项目补充下一步行动
                  </button>
                ) : (
                  <TaskEditor
                    defaultProjectId={currentProject.id}
                    onSubmit={(val) => {
                      createTask(val);
                      setIsAdding(false);
                    }}
                    onCancel={() => setIsAdding(false)}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

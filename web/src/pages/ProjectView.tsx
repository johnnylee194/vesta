import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Settings2, Plus, PauseCircle, CheckCircle2, ListOrdered, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useVesta } from '@/store/VestaContext';
import { computeAvailability } from '@/lib/availability';
import { TaskTree } from '@/components/TaskTree';
import { TaskEditor } from '@/components/TaskEditor';
import { ProjectModal } from '@/components/ProjectModal';

export const ProjectView: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { projects, tasks, createTask, updateProject, deleteProject } = useVesta();

  const [isAdding, setIsAdding] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const project = useMemo(
    () => projects.find((p) => p.id === projectId) ?? null,
    [projects, projectId]
  );

  const avail = useMemo(() => computeAvailability(projects, tasks), [projects, tasks]);

  const projectTasks = useMemo(() => {
    const allInProject = tasks.filter((t) => t.project_id === projectId);
    if (!onlyAvailable) return allInProject;
    return allInProject.filter((t) => avail.statusByTaskId.get(t.id) === 'available');
  }, [tasks, projectId, onlyAvailable, avail.statusByTaskId]);

  if (!project) {
    return (
      <div className="max-w-2xl mx-auto py-8 text-center text-muted-foreground">
        未找到该项目或项目已被删除。
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-4">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: project.color || '#ea580c' }}
            />
            <h1 className="text-2xl font-bold">{project.name}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                project.type === 'sequential'
                  ? 'bg-purple-50 text-purple-700'
                  : 'bg-sky-50 text-sky-700'
              }`}
            >
              {project.type === 'sequential' ? (
                <>
                  <ListOrdered className="h-3 w-3" /> 顺序推进
                </>
              ) : (
                <>
                  <Layers className="h-3 w-3" /> 平行推进
                </>
              )}
            </span>

            {project.status === 'on_hold' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                <PauseCircle className="h-3 w-3" /> 暂停搁置
              </span>
            )}
            {project.status === 'completed' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> 已完结
              </span>
            )}

            {project.review_interval && (
              <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                每 {project.review_interval} 天检视
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={onlyAvailable ? 'default' : 'outline'}
            size="sm"
            className="h-8 text-xs"
            onClick={() => setOnlyAvailable((prev) => !prev)}
          >
            {onlyAvailable ? '仅看可用' : '显示全部'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5"
            onClick={() => setEditModalOpen(true)}
          >
            <Settings2 className="h-3.5 w-3.5" />
            项目设置
          </Button>
        </div>
      </div>

      <div className="mb-4">
        <TaskTree
          tasks={projectTasks}
          defaultProjectId={project.id}
          emptyText="该项目下暂无任务，点击下方按钮开始拆解行动步骤"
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
          添加任务到此项目
        </button>
      ) : (
        <TaskEditor
          defaultProjectId={project.id}
          onSubmit={(val) => {
            createTask(val);
            setIsAdding(false);
          }}
          onCancel={() => setIsAdding(false)}
        />
      )}

      <ProjectModal
        open={editModalOpen}
        project={project}
        onClose={() => setEditModalOpen(false)}
        onSave={(data) => updateProject(project.id, data)}
        onDelete={() => {
          deleteProject(project.id);
          navigate('/app/inbox', { replace: true });
        }}
      />
    </div>
  );
};

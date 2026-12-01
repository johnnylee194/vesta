import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Folder, CheckCircle2, Circle, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useVesta } from '@/store/VestaContext';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({ open, onClose }) => {
  const navigate = useNavigate();
  const { projects, tasks, toggleTaskStatus } = useVesta();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const trimmed = query.trim().toLowerCase();

  const matchedProjects = useMemo(() => {
    if (!trimmed) return projects.slice(0, 5);
    return projects.filter((p) => p.name.toLowerCase().includes(trimmed));
  }, [projects, trimmed]);

  const matchedTasks = useMemo(() => {
    if (!trimmed) return [];
    return tasks
      .filter(
        (t) =>
          t.content.toLowerCase().includes(trimmed) ||
          (t.description && t.description.toLowerCase().includes(trimmed))
      )
      .slice(0, 20);
  }, [tasks, trimmed]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-20 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border bg-background shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b px-3 py-2.5">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索项目、待办或已完成任务..."
            className="border-none shadow-none focus-visible:ring-0 h-8 text-sm px-0"
            autoFocus
          />
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-3">
          {matchedProjects.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-muted-foreground px-2 mb-1">
                项目
              </div>
              {matchedProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    navigate(`/app/projects/${p.id}`);
                    onClose();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm hover:bg-muted text-left"
                >
                  <Folder className="h-4 w-4" style={{ color: p.color || '#ea580c' }} />
                  <span className="truncate">{p.name}</span>
                </button>
              ))}
            </div>
          )}

          {trimmed && (
            <div>
              <div className="text-[11px] font-semibold text-muted-foreground px-2 mb-1">
                任务（{matchedTasks.length}）
              </div>
              {matchedTasks.length === 0 ? (
                <div className="text-xs text-muted-foreground px-2.5 py-4 text-center">
                  未找到匹配“{query}”的任务
                </div>
              ) : (
                matchedTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md hover:bg-muted text-sm"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTaskStatus(t.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      {t.status === 1 ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                      )}
                      <span
                        className={`truncate ${
                          t.status === 1 ? 'line-through text-muted-foreground' : ''
                        }`}
                      >
                        {t.content}
                      </span>
                    </button>
                    {t.project_id && (
                      <button
                        type="button"
                        onClick={() => {
                          navigate(`/app/projects/${t.project_id}`);
                          onClose();
                        }}
                        className="text-[11px] text-muted-foreground hover:text-foreground shrink-0"
                      >
                        定位
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

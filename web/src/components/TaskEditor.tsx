import React, { useState } from 'react';
import {
  CalendarClock,
  CalendarX2,
  Star,
  Repeat,
  Folder,
  Tag as TagIcon,
  ListOrdered,
  X,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useVesta } from '@/store/VestaContext';
import {
  atDayOffsetMs,
  formatShortDate,
  fromDateInputValue,
  nextMondayMs,
  toDateInputValue,
} from '@/lib/dateUtils';
import {
  formatRepeatRule,
  parseRepeatRule,
  serializeRepeatRule,
  type RepeatMode,
  type RepeatRule,
  type RepeatUnit,
} from '@/lib/repeat';
import type { ActionMode, Task } from '@/types/models';

export interface TaskFormValue {
  content: string;
  description: string;
  project_id: string | null;
  parent_id: string | null;
  type: ActionMode | null;
  flagged: number;
  defer_date: number | null;
  due_date: number | null;
  repeat_rule: string | null;
  tagIds: string[];
}

interface TaskEditorProps {
  initialTask?: Task | null;
  initialTagIds?: string[];
  defaultProjectId?: string | null;
  defaultParentId?: string | null;
  submitLabel?: string;
  onSubmit: (value: TaskFormValue) => void;
  onCancel?: () => void;
  onDelete?: () => void;
}

const WEEKDAYS = [
  { value: 1, label: '一' },
  { value: 2, label: '二' },
  { value: 3, label: '三' },
  { value: 4, label: '四' },
  { value: 5, label: '五' },
  { value: 6, label: '六' },
  { value: 0, label: '日' },
];

type ActivePanel = null | 'defer' | 'due' | 'repeat' | 'project' | 'tags';

export const TaskEditor: React.FC<TaskEditorProps> = ({
  initialTask,
  initialTagIds = [],
  defaultProjectId = null,
  defaultParentId = null,
  submitLabel,
  onSubmit,
  onCancel,
  onDelete,
}) => {
  const { projects, tags, createTag } = useVesta();

  const [content, setContent] = useState(initialTask?.content ?? '');
  const [description, setDescription] = useState(initialTask?.description ?? '');
  const [projectId, setProjectId] = useState<string | null>(
    initialTask ? initialTask.project_id : defaultProjectId
  );
  const [taskType, setTaskType] = useState<ActionMode | null>(initialTask?.type ?? null);
  const [flagged, setFlagged] = useState<number>(initialTask?.flagged ?? 0);
  const [deferDate, setDeferDate] = useState<number | null>(initialTask?.defer_date ?? null);
  const [dueDate, setDueDate] = useState<number | null>(initialTask?.due_date ?? null);
  const [repeatRule, setRepeatRule] = useState<RepeatRule | null>(() =>
    parseRepeatRule(initialTask?.repeat_rule)
  );
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(initialTagIds);
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [newTagName, setNewTagName] = useState('');

  // Local draft state for repeat panel
  const [repMode, setRepMode] = useState<RepeatMode>(repeatRule?.mode ?? 'fixed_schedule');
  const [repInterval, setRepInterval] = useState<number>(repeatRule?.interval ?? 1);
  const [repUnit, setRepUnit] = useState<RepeatUnit>(repeatRule?.unit ?? 'week');
  const [repWeekdays, setRepWeekdays] = useState<number[]>(repeatRule?.weekdays ?? []);

  const togglePanel = (panel: ActivePanel) => {
    setActivePanel((prev) => (prev === panel ? null : panel));
  };

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleQuickCreateTag = () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    const created = createTag(trimmed);
    if (created) {
      setSelectedTagIds((prev) => [...prev, created.id]);
      setNewTagName('');
    }
  };

  const applyRepeatDraft = () => {
    const next: RepeatRule = {
      mode: repMode,
      interval: Math.max(1, Number(repInterval) || 1),
      unit: repUnit,
      weekdays:
        repMode === 'fixed_schedule' && repUnit === 'week' && repWeekdays.length > 0
          ? repWeekdays
          : undefined,
    };
    setRepeatRule(next);
    setActivePanel(null);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    onSubmit({
      content: content.trim(),
      description: description.trim(),
      project_id: projectId,
      parent_id: initialTask ? initialTask.parent_id : defaultParentId,
      type: taskType,
      flagged,
      defer_date: deferDate,
      due_date: dueDate,
      repeat_rule: serializeRepeatRule(repeatRule),
      tagIds: selectedTagIds,
    });
    if (!initialTask) {
      setContent('');
      setDescription('');
      setDeferDate(null);
      setDueDate(null);
      setFlagged(0);
      setRepeatRule(null);
      setSelectedTagIds([]);
      setTaskType(null);
      setActivePanel(null);
    }
  };

  const selectedProject = projects.find((p) => p.id === projectId);

  return (
    <form onSubmit={handleFormSubmit} className="rounded-xl border bg-card p-3.5 shadow-sm space-y-3">
      <div className="space-y-1.5">
        <Input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="输入任务标题（原样保留，绝不误吞文字）..."
          className="border-none shadow-none px-1 text-sm font-medium focus-visible:ring-0"
          autoFocus
        />
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="备注说明（可选）"
          className="border-none shadow-none px-1 h-7 text-xs text-muted-foreground focus-visible:ring-0"
        />
      </div>

      {/* Pure visual capsule buttons */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t">
        <button
          type="button"
          onClick={() => togglePanel('defer')}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs border transition-colors ${
            deferDate
              ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
              : 'hover:bg-muted text-muted-foreground'
          }`}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          <span>{deferDate ? `开始：${formatShortDate(deferDate)}` : '计划开始'}</span>
        </button>

        <button
          type="button"
          onClick={() => togglePanel('due')}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs border transition-colors ${
            dueDate
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'hover:bg-muted text-muted-foreground'
          }`}
        >
          <CalendarX2 className="h-3.5 w-3.5" />
          <span>{dueDate ? `死线：${formatShortDate(dueDate)}` : '硬死线'}</span>
        </button>

        <button
          type="button"
          onClick={() => setFlagged((prev) => (prev ? 0 : 1))}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs border transition-colors ${
            flagged
              ? 'bg-amber-50 border-amber-300 text-amber-700'
              : 'hover:bg-muted text-muted-foreground'
          }`}
        >
          <Star className="h-3.5 w-3.5" fill={flagged ? 'currentColor' : 'none'} />
          <span>{flagged ? '已标星' : '星标'}</span>
        </button>

        <button
          type="button"
          onClick={() => togglePanel('repeat')}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs border transition-colors ${
            repeatRule
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'hover:bg-muted text-muted-foreground'
          }`}
        >
          <Repeat className="h-3.5 w-3.5" />
          <span>{repeatRule ? formatRepeatRule(repeatRule) : '重复'}</span>
        </button>

        <button
          type="button"
          onClick={() => togglePanel('project')}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs border transition-colors ${
            selectedProject
              ? 'bg-orange-50 border-orange-200 text-orange-700'
              : 'hover:bg-muted text-muted-foreground'
          }`}
        >
          <Folder className="h-3.5 w-3.5" />
          <span>{selectedProject ? selectedProject.name : '收件箱'}</span>
        </button>

        <button
          type="button"
          onClick={() => togglePanel('tags')}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs border transition-colors ${
            selectedTagIds.length > 0
              ? 'bg-slate-100 border-slate-300 text-slate-800'
              : 'hover:bg-muted text-muted-foreground'
          }`}
        >
          <TagIcon className="h-3.5 w-3.5" />
          <span>{selectedTagIds.length > 0 ? `标签 (${selectedTagIds.length})` : '标签'}</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setTaskType((prev) =>
              prev === null ? 'sequential' : prev === 'sequential' ? 'parallel' : null
            )
          }
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs border transition-colors ${
            taskType === 'sequential'
              ? 'bg-purple-50 border-purple-200 text-purple-700'
              : taskType === 'parallel'
                ? 'bg-sky-50 border-sky-200 text-sky-700'
                : 'hover:bg-muted text-muted-foreground'
          }`}
          title="点击切换子步骤执行顺序：继承上级 / 顺序解锁 / 平行推进"
        >
          <ListOrdered className="h-3.5 w-3.5" />
          <span>
            {taskType === 'sequential'
              ? '子步骤：顺序'
              : taskType === 'parallel'
                ? '子步骤：平行'
                : '子步骤：继承'}
          </span>
        </button>
      </div>

      {/* Expandable quick-picker panels */}
      {activePanel === 'defer' && (
        <div className="rounded-lg bg-muted/40 p-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground font-medium">计划开始：</span>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setDeferDate(atDayOffsetMs(0)); setActivePanel(null); }}>今天</Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setDeferDate(atDayOffsetMs(1)); setActivePanel(null); }}>明天</Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setDeferDate(nextMondayMs()); setActivePanel(null); }}>下周一</Button>
          <input
            type="date"
            value={toDateInputValue(deferDate)}
            onChange={(e) => setDeferDate(fromDateInputValue(e.target.value, 9))}
            className="h-7 rounded-md border bg-background px-2 text-xs"
          />
          {deferDate && (
            <Button type="button" size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" onClick={() => { setDeferDate(null); setActivePanel(null); }}>
              <X className="h-3 w-3 mr-1" />清除
            </Button>
          )}
        </div>
      )}

      {activePanel === 'due' && (
        <div className="rounded-lg bg-muted/40 p-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground font-medium">硬性死线：</span>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setDueDate(atDayOffsetMs(0, 18)); setActivePanel(null); }}>今天</Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setDueDate(atDayOffsetMs(1, 18)); setActivePanel(null); }}>明天</Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setDueDate(nextMondayMs(18)); setActivePanel(null); }}>下周一</Button>
          <input
            type="date"
            value={toDateInputValue(dueDate)}
            onChange={(e) => setDueDate(fromDateInputValue(e.target.value, 18))}
            className="h-7 rounded-md border bg-background px-2 text-xs"
          />
          {dueDate && (
            <Button type="button" size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" onClick={() => { setDueDate(null); setActivePanel(null); }}>
              <X className="h-3 w-3 mr-1" />清除
            </Button>
          )}
        </div>
      )}

      {activePanel === 'repeat' && (
        <div className="rounded-lg bg-muted/40 p-3 space-y-2.5 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRepMode('fixed_schedule')}
              className={`px-2.5 py-1 rounded-md border font-medium ${
                repMode === 'fixed_schedule'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground'
              }`}
            >
              固定日历周期
            </button>
            <button
              type="button"
              onClick={() => setRepMode('after_completion')}
              className={`px-2.5 py-1 rounded-md border font-medium ${
                repMode === 'after_completion'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground'
              }`}
            >
              完成后顺延
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span>{repMode === 'after_completion' ? '完成后隔' : '每'}</span>
            <input
              type="number"
              min={1}
              max={365}
              value={repInterval}
              onChange={(e) => setRepInterval(Math.max(1, Number(e.target.value) || 1))}
              className="w-16 h-7 rounded-md border bg-background px-2 text-xs"
            />
            <select
              value={repUnit}
              onChange={(e) => setRepUnit(e.target.value as RepeatUnit)}
              className="h-7 rounded-md border bg-background px-2 text-xs"
            >
              <option value="day">天</option>
              <option value="week">周</option>
              <option value="month">个月</option>
              <option value="year">年</option>
            </select>
          </div>

          {repMode === 'fixed_schedule' && repUnit === 'week' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-muted-foreground">指定周几：</span>
              {WEEKDAYS.map((wd) => {
                const active = repWeekdays.includes(wd.value);
                return (
                  <button
                    key={wd.value}
                    type="button"
                    onClick={() =>
                      setRepWeekdays((prev) =>
                        active ? prev.filter((d) => d !== wd.value) : [...prev, wd.value]
                      )
                    }
                    className={`w-6 h-6 rounded-full text-xs border ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-background text-muted-foreground'
                    }`}
                  >
                    {wd.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <Button type="button" size="sm" className="h-7 text-xs" onClick={applyRepeatDraft}>
              应用重复规则
            </Button>
            {repeatRule && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => {
                  setRepeatRule(null);
                  setActivePanel(null);
                }}
              >
                清除重复
              </Button>
            )}
          </div>
        </div>
      )}

      {activePanel === 'project' && (
        <div className="rounded-lg bg-muted/40 p-2.5 flex flex-wrap gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => { setProjectId(null); setActivePanel(null); }}
            className={`px-2.5 py-1 rounded-md border ${
              projectId === null ? 'bg-primary text-primary-foreground border-primary' : 'bg-background'
            }`}
          >
            收件箱
          </button>
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { setProjectId(p.id); setActivePanel(null); }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border ${
                projectId === p.id ? 'bg-primary text-primary-foreground border-primary' : 'bg-background'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color || '#f97316' }} />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      )}

      {activePanel === 'tags' && (
        <div className="rounded-lg bg-muted/40 p-2.5 space-y-2 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => {
              const active = selectedTagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  className={`px-2.5 py-1 rounded-full border ${
                    active ? 'bg-slate-800 text-white border-slate-800' : 'bg-background text-foreground'
                  }`}
                >
                  #{tag.name}
                </button>
              );
            })}
            {tags.length === 0 && <span className="text-muted-foreground">暂无标签，可在下方快速新建</span>}
          </div>
          <div className="flex items-center gap-1.5">
            <Input
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder="新建标签名称..."
              className="h-7 text-xs bg-background"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleQuickCreateTag();
                }
              }}
            />
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs shrink-0" onClick={handleQuickCreateTag}>
              <Plus className="h-3 w-3 mr-1" />新建
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-1">
        <div>
          {onDelete && (
            <Button type="button" size="sm" variant="ghost" className="h-8 text-xs text-red-600 hover:text-red-700" onClick={onDelete}>
              删除任务
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {onCancel && (
            <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={onCancel}>
              取消
            </Button>
          )}
          <Button type="submit" size="sm" className="h-8 text-xs" disabled={!content.trim()}>
            {submitLabel ?? (initialTask ? '保存修改' : '添加任务')}
          </Button>
        </div>
      </div>
    </form>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { atDayOffsetMs, formatShortDate, nextMondayMs } from '../lib/dateUtils';
import {
  formatRepeatRule,
  parseRepeatRule,
  serializeRepeatRule,
  type RepeatMode,
  type RepeatRule,
  type RepeatUnit,
} from '../lib/repeat';
import type { ActionMode, Project, Tag, Task } from '../types/models';

export interface MobileTaskFormValue {
  content: string;
  description: string;
  project_id: string | null;
  parent_id: string | null;
  type: ActionMode | null;
  flagged: number;
  defer_date: number | null;
  due_date: number | null;
  reminder_time: number | null;
  repeat_rule: string | null;
  tagIds: string[];
}

interface TaskEditorModalProps {
  visible: boolean;
  initialTask?: Task | null;
  initialTagIds?: string[];
  defaultProjectId?: string | null;
  defaultParentId?: string | null;
  projects: Project[];
  tags: Tag[];
  onQuickCreateTag: (name: string) => Promise<Tag | null>;
  onClose: () => void;
  onSave: (value: MobileTaskFormValue) => void;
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

type Panel = null | 'defer' | 'due' | 'reminder' | 'repeat' | 'project' | 'tags';

export function TaskEditorModal({
  visible,
  initialTask,
  initialTagIds = [],
  defaultProjectId = null,
  defaultParentId = null,
  projects,
  tags,
  onQuickCreateTag,
  onClose,
  onSave,
  onDelete,
}: TaskEditorModalProps) {
  const [content, setContent] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [taskType, setTaskType] = useState<ActionMode | null>(null);
  const [flagged, setFlagged] = useState(0);
  const [deferDate, setDeferDate] = useState<number | null>(null);
  const [dueDate, setDueDate] = useState<number | null>(null);
  const [reminderTime, setReminderTime] = useState<number | null>(null);
  const [repeatRule, setRepeatRule] = useState<RepeatRule | null>(null);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [activePanel, setActivePanel] = useState<Panel>(null);

  const [repMode, setRepMode] = useState<RepeatMode>('fixed_schedule');
  const [repInterval, setRepInterval] = useState('1');
  const [repUnit, setRepUnit] = useState<RepeatUnit>('week');
  const [repWeekdays, setRepWeekdays] = useState<number[]>([]);
  const [newTagName, setNewTagName] = useState('');

  useEffect(() => {
    if (visible) {
      setContent(initialTask?.content ?? '');
      setDescription(initialTask?.description ?? '');
      setProjectId(initialTask ? initialTask.project_id : defaultProjectId);
      setTaskType(initialTask?.type ?? null);
      setFlagged(initialTask?.flagged ?? 0);
      setDeferDate(initialTask?.defer_date ?? null);
      setDueDate(initialTask?.due_date ?? null);
      setReminderTime(initialTask?.reminder_time ?? null);
      const parsed = parseRepeatRule(initialTask?.repeat_rule);
      setRepeatRule(parsed);
      setRepMode(parsed?.mode ?? 'fixed_schedule');
      setRepInterval(String(parsed?.interval ?? 1));
      setRepUnit(parsed?.unit ?? 'week');
      setRepWeekdays(parsed?.weekdays ?? []);
      setSelectedTagIds(initialTagIds);
      setActivePanel(null);
      setNewTagName('');
    }
  }, [visible, initialTask, initialTagIds, defaultProjectId]);

  const togglePanel = (p: Panel) => setActivePanel((prev) => (prev === p ? null : p));

  const handleSave = () => {
    if (!content.trim()) return;
    onSave({
      content: content.trim(),
      description: description.trim(),
      project_id: projectId,
      parent_id: initialTask ? initialTask.parent_id : defaultParentId,
      type: taskType,
      flagged,
      defer_date: deferDate,
      due_date: dueDate,
      reminder_time: reminderTime,
      repeat_rule: serializeRepeatRule(repeatRule),
      tagIds: selectedTagIds,
    });
    onClose();
  };

  const applyRepeat = () => {
    const intervalNum = Math.max(1, parseInt(repInterval, 10) || 1);
    setRepeatRule({
      mode: repMode,
      interval: intervalNum,
      unit: repUnit,
      weekdays:
        repMode === 'fixed_schedule' && repUnit === 'week' && repWeekdays.length > 0
          ? repWeekdays
          : undefined,
    });
    setActivePanel(null);
  };

  const handleCreateTag = async () => {
    if (!newTagName.trim()) return;
    const created = await onQuickCreateTag(newTagName.trim());
    if (created) {
      setSelectedTagIds((prev) => [...prev, created.id]);
      setNewTagName('');
    }
  };

  const selectedProject = projects.find((p) => p.id === projectId);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {initialTask ? '编辑任务' : defaultParentId ? '新建子步骤' : '快速新建任务'}
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeText}>关闭</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
            <TextInput
              style={styles.titleInput}
              value={content}
              onChangeText={setContent}
              placeholder="输入任务标题（原样保留，零误吞）..."
              autoFocus
            />
            <TextInput
              style={styles.descInput}
              value={description}
              onChangeText={setDescription}
              placeholder="备注说明（可选）"
              multiline
            />

            {/* Pure visual capsule buttons */}
            <View style={styles.pillWrap}>
              <TouchableOpacity
                style={[styles.pill, deferDate ? styles.pillIndigo : undefined]}
                onPress={() => togglePanel('defer')}
              >
                <Text style={[styles.pillText, deferDate ? styles.pillIndigoText : undefined]}>
                  {deferDate ? `开始：${formatShortDate(deferDate)}` : '计划开始'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.pill, dueDate ? styles.pillRed : undefined]}
                onPress={() => togglePanel('due')}
              >
                <Text style={[styles.pillText, dueDate ? styles.pillRedText : undefined]}>
                  {dueDate ? `死线：${formatShortDate(dueDate)}` : '硬死线'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.pill, reminderTime ? styles.pillAmber : undefined]}
                onPress={() => togglePanel('reminder')}
              >
                <Text style={[styles.pillText, reminderTime ? styles.pillAmberText : undefined]}>
                  {reminderTime ? `提醒：${formatShortDate(reminderTime)}` : '闹钟提醒'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.pill, flagged ? styles.pillAmber : undefined]}
                onPress={() => setFlagged((prev) => (prev ? 0 : 1))}
              >
                <Text style={[styles.pillText, flagged ? styles.pillAmberText : undefined]}>
                  {flagged ? '★ 已标星' : '☆ 星标'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.pill, repeatRule ? styles.pillGreen : undefined]}
                onPress={() => togglePanel('repeat')}
              >
                <Text style={[styles.pillText, repeatRule ? styles.pillGreenText : undefined]}>
                  {repeatRule ? formatRepeatRule(repeatRule) : '重复'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.pill, selectedProject ? styles.pillOrange : undefined]}
                onPress={() => togglePanel('project')}
              >
                <Text style={[styles.pillText, selectedProject ? styles.pillOrangeText : undefined]}>
                  {selectedProject ? selectedProject.name : '收件箱'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.pill, selectedTagIds.length > 0 ? styles.pillSlate : undefined]}
                onPress={() => togglePanel('tags')}
              >
                <Text style={styles.pillText}>
                  {selectedTagIds.length > 0 ? `标签 (${selectedTagIds.length})` : '标签'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.pill, taskType === 'sequential' ? styles.pillPurple : undefined]}
                onPress={() =>
                  setTaskType((prev) =>
                    prev === null ? 'sequential' : prev === 'sequential' ? 'parallel' : null
                  )
                }
              >
                <Text style={styles.pillText}>
                  {taskType === 'sequential'
                    ? '子步骤：顺序'
                    : taskType === 'parallel'
                      ? '子步骤：平行'
                      : '子步骤：继承'}
                </Text>
              </TouchableOpacity>
            </View>

            {activePanel === 'defer' && (
              <View style={styles.panelBox}>
                <Text style={styles.panelTitle}>选择计划开始日（推迟日）</Text>
                <View style={styles.rowWrap}>
                  <TouchableOpacity style={styles.chipBtn} onPress={() => { setDeferDate(atDayOffsetMs(0)); setActivePanel(null); }}>
                    <Text style={styles.chipText}>今天</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.chipBtn} onPress={() => { setDeferDate(atDayOffsetMs(1)); setActivePanel(null); }}>
                    <Text style={styles.chipText}>明天</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.chipBtn} onPress={() => { setDeferDate(atDayOffsetMs(3)); setActivePanel(null); }}>
                    <Text style={styles.chipText}>3 天后</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.chipBtn} onPress={() => { setDeferDate(nextMondayMs()); setActivePanel(null); }}>
                    <Text style={styles.chipText}>下周一</Text>
                  </TouchableOpacity>
                  {deferDate ? (
                    <TouchableOpacity style={styles.chipBtn} onPress={() => { setDeferDate(null); setActivePanel(null); }}>
                      <Text style={styles.clearText}>清除</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            )}

            {activePanel === 'due' && (
              <View style={styles.panelBox}>
                <Text style={styles.panelTitle}>选择硬性截止日（死线）</Text>
                <View style={styles.rowWrap}>
                  <TouchableOpacity style={styles.chipBtn} onPress={() => { setDueDate(atDayOffsetMs(0, 18)); setActivePanel(null); }}>
                    <Text style={styles.chipText}>今天</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.chipBtn} onPress={() => { setDueDate(atDayOffsetMs(1, 18)); setActivePanel(null); }}>
                    <Text style={styles.chipText}>明天</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.chipBtn} onPress={() => { setDueDate(atDayOffsetMs(7, 18)); setActivePanel(null); }}>
                    <Text style={styles.chipText}>7 天后</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.chipBtn} onPress={() => { setDueDate(nextMondayMs(18)); setActivePanel(null); }}>
                    <Text style={styles.chipText}>下周一</Text>
                  </TouchableOpacity>
                  {dueDate ? (
                    <TouchableOpacity style={styles.chipBtn} onPress={() => { setDueDate(null); setActivePanel(null); }}>
                      <Text style={styles.clearText}>清除</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            )}

            {activePanel === 'reminder' && (
              <View style={styles.panelBox}>
                <Text style={styles.panelTitle}>离线本地闹钟提醒</Text>
                <View style={styles.rowWrap}>
                  <TouchableOpacity
                    style={styles.chipBtn}
                    onPress={() => {
                      setReminderTime(Date.now() + 3600000);
                      setActivePanel(null);
                    }}
                  >
                    <Text style={styles.chipText}>1 小时后</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.chipBtn}
                    onPress={() => {
                      setReminderTime(atDayOffsetMs(0, 20));
                      setActivePanel(null);
                    }}
                  >
                    <Text style={styles.chipText}>今晚 20:00</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.chipBtn}
                    onPress={() => {
                      setReminderTime(atDayOffsetMs(1, 9));
                      setActivePanel(null);
                    }}
                  >
                    <Text style={styles.chipText}>明天 09:00</Text>
                  </TouchableOpacity>
                  {reminderTime ? (
                    <TouchableOpacity
                      style={styles.chipBtn}
                      onPress={() => {
                        setReminderTime(null);
                        setActivePanel(null);
                      }}
                    >
                      <Text style={styles.clearText}>清除</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            )}

            {activePanel === 'repeat' && (
              <View style={styles.panelBox}>
                <Text style={styles.panelTitle}>设置周期性重复</Text>
                <View style={styles.rowWrap}>
                  <TouchableOpacity
                    style={[styles.chipBtn, repMode === 'fixed_schedule' && styles.chipActive]}
                    onPress={() => setRepMode('fixed_schedule')}
                  >
                    <Text style={[styles.chipText, repMode === 'fixed_schedule' && styles.chipActiveText]}>
                      固定日历周期
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.chipBtn, repMode === 'after_completion' && styles.chipActive]}
                    onPress={() => setRepMode('after_completion')}
                  >
                    <Text style={[styles.chipText, repMode === 'after_completion' && styles.chipActiveText]}>
                      完成后顺延
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={[styles.rowWrap, { alignItems: 'center', marginTop: 8 }]}>
                  <Text style={styles.chipText}>{repMode === 'after_completion' ? '完成后隔' : '每'}</Text>
                  <TextInput
                    style={styles.numInput}
                    value={repInterval}
                    onChangeText={setRepInterval}
                    keyboardType="number-pad"
                  />
                  {(['day', 'week', 'month', 'year'] as RepeatUnit[]).map((u) => (
                    <TouchableOpacity
                      key={u}
                      style={[styles.chipBtn, repUnit === u && styles.chipActive]}
                      onPress={() => setRepUnit(u)}
                    >
                      <Text style={[styles.chipText, repUnit === u && styles.chipActiveText]}>
                        {u === 'day' ? '天' : u === 'week' ? '周' : u === 'month' ? '月' : '年'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {repMode === 'fixed_schedule' && repUnit === 'week' && (
                  <View style={[styles.rowWrap, { marginTop: 8 }]}>
                    {WEEKDAYS.map((wd) => {
                      const active = repWeekdays.includes(wd.value);
                      return (
                        <TouchableOpacity
                          key={wd.value}
                          style={[styles.dayCircle, active && styles.chipActive]}
                          onPress={() =>
                            setRepWeekdays((prev) =>
                              active ? prev.filter((d) => d !== wd.value) : [...prev, wd.value]
                            )
                          }
                        >
                          <Text style={[styles.chipText, active && styles.chipActiveText]}>
                            {wd.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                <View style={[styles.rowWrap, { marginTop: 10 }]}>
                  <TouchableOpacity style={styles.applyBtn} onPress={applyRepeat}>
                    <Text style={styles.applyBtnText}>应用重复</Text>
                  </TouchableOpacity>
                  {repeatRule && (
                    <TouchableOpacity
                      style={styles.chipBtn}
                      onPress={() => {
                        setRepeatRule(null);
                        setActivePanel(null);
                      }}
                    >
                      <Text style={styles.clearText}>清除</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {activePanel === 'project' && (
              <View style={styles.panelBox}>
                <Text style={styles.panelTitle}>所属项目</Text>
                <View style={styles.rowWrap}>
                  <TouchableOpacity
                    style={[styles.chipBtn, projectId === null && styles.chipActive]}
                    onPress={() => { setProjectId(null); setActivePanel(null); }}
                  >
                    <Text style={[styles.chipText, projectId === null && styles.chipActiveText]}>收件箱</Text>
                  </TouchableOpacity>
                  {projects.map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.chipBtn, projectId === p.id && styles.chipActive]}
                      onPress={() => { setProjectId(p.id); setActivePanel(null); }}
                    >
                      <Text style={[styles.chipText, projectId === p.id && styles.chipActiveText]}>{p.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {activePanel === 'tags' && (
              <View style={styles.panelBox}>
                <Text style={styles.panelTitle}>上下文标签</Text>
                <View style={styles.rowWrap}>
                  {tags.map((t) => {
                    const active = selectedTagIds.includes(t.id);
                    return (
                      <TouchableOpacity
                        key={t.id}
                        style={[styles.chipBtn, active && styles.chipActive]}
                        onPress={() =>
                          setSelectedTagIds((prev) =>
                            active ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                          )
                        }
                      >
                        <Text style={[styles.chipText, active && styles.chipActiveText]}>#{t.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={styles.tagInputRow}>
                  <TextInput
                    style={styles.tagInput}
                    value={newTagName}
                    onChangeText={setNewTagName}
                    placeholder="新建标签..."
                  />
                  <TouchableOpacity style={styles.applyBtn} onPress={() => void handleCreateTag()}>
                    <Text style={styles.applyBtnText}>新建</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
            {initialTask && onDelete ? (
              <TouchableOpacity
                onPress={() => {
                  onDelete();
                  onClose();
                }}
              >
                <Text style={styles.deleteText}>删除任务</Text>
              </TouchableOpacity>
            ) : (
              <View />
            )}
            <TouchableOpacity
              style={[styles.saveBtn, !content.trim() && styles.saveBtnDisabled]}
              disabled={!content.trim()}
              onPress={handleSave}
            >
              <Text style={styles.saveBtnText}>{initialTask ? '保存修改' : '添加任务'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingBottom: 20,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  closeText: {
    fontSize: 14,
    color: '#64748b',
  },
  body: {
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  titleInput: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    paddingVertical: 8,
  },
  descInput: {
    fontSize: 13,
    color: '#475569',
    paddingVertical: 6,
    marginBottom: 10,
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  pillText: {
    fontSize: 12,
    color: '#475569',
  },
  pillIndigo: { backgroundColor: '#eef2ff', borderColor: '#c7d2fe' },
  pillIndigoText: { color: '#4338ca' },
  pillRed: { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
  pillRedText: { color: '#b91c1c' },
  pillAmber: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  pillAmberText: { color: '#b45309' },
  pillGreen: { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
  pillGreenText: { color: '#047857' },
  pillOrange: { backgroundColor: '#fff7ed', borderColor: '#fed7aa' },
  pillOrangeText: { color: '#c2410c' },
  pillSlate: { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' },
  pillPurple: { backgroundColor: '#faf5ff', borderColor: '#e9d5ff' },
  panelBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
    marginBottom: 8,
  },
  panelTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 8,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  chipActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  chipText: {
    fontSize: 12,
    color: '#334155',
  },
  chipActiveText: {
    color: '#ffffff',
  },
  clearText: {
    fontSize: 12,
    color: '#dc2626',
  },
  numInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    backgroundColor: '#ffffff',
    width: 48,
    paddingHorizontal: 8,
    paddingVertical: 4,
    textAlign: 'center',
    fontSize: 13,
  },
  dayCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  applyBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  tagInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    alignItems: 'center',
  },
  tagInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  deleteText: {
    color: '#dc2626',
    fontSize: 13,
    fontWeight: '600',
  },
  saveBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  saveBtnDisabled: {
    opacity: 0.5,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
});

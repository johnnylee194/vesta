import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import type { ActionMode, Project, ProjectStatus } from '../types/models';

const COLORS = ['#ea580c', '#ef4444', '#f59e0b', '#10b981', '#0ea5e9', '#6366f1', '#a855f7'];

interface ProjectEditorModalProps {
  visible: boolean;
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

export function ProjectEditorModal({
  visible,
  project,
  onClose,
  onSave,
  onDelete,
}: ProjectEditorModalProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('#ea580c');
  const [type, setType] = useState<ActionMode>('parallel');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [reviewInterval, setReviewInterval] = useState<number | null>(7);

  useEffect(() => {
    if (visible) {
      setName(project?.name ?? '');
      setColor(project?.color ?? '#ea580c');
      setType(project?.type ?? 'parallel');
      setStatus(project?.status ?? 'active');
      setReviewInterval(project ? project.review_interval : 7);
    }
  }, [visible, project]);

  const handleSave = () => {
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      color,
      type,
      status,
      review_interval: reviewInterval,
    });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{project ? '编辑项目' : '新建项目'}</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.close}>关闭</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>项目名称</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="例如：独立开发 Vesta"
            autoFocus
          />

          <Text style={styles.label}>颜色标识</Text>
          <View style={styles.row}>
            {COLORS.map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.dot, { backgroundColor: c }, color === c && styles.dotActive]}
                onPress={() => setColor(c)}
              />
            ))}
          </View>

          <Text style={styles.label}>执行模式</Text>
          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.chip, type === 'parallel' && styles.chipActive]}
              onPress={() => setType('parallel')}
            >
              <Text style={[styles.chipText, type === 'parallel' && styles.chipActiveText]}>
                平行推进
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chip, type === 'sequential' && styles.chipActive]}
              onPress={() => setType('sequential')}
            >
              <Text style={[styles.chipText, type === 'sequential' && styles.chipActiveText]}>
                顺序解锁
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>项目状态</Text>
          <View style={styles.row}>
            {(
              [
                { value: 'active', label: '进行中' },
                { value: 'on_hold', label: '暂停搁置' },
                { value: 'completed', label: '已完结' },
              ] as const
            ).map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={[styles.chip, status === opt.value && styles.chipActive]}
                onPress={() => setStatus(opt.value)}
              >
                <Text style={[styles.chipText, status === opt.value && styles.chipActiveText]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>定期检视周期</Text>
          <View style={styles.row}>
            {[
              { value: 7, label: '每 7 天' },
              { value: 14, label: '每 14 天' },
              { value: 30, label: '每 30 天' },
              { value: null, label: '不检视' },
            ].map((opt) => (
              <TouchableOpacity
                key={String(opt.value)}
                style={[styles.chip, reviewInterval === opt.value && styles.chipActive]}
                onPress={() => setReviewInterval(opt.value)}
              >
                <Text
                  style={[
                    styles.chipText,
                    reviewInterval === opt.value && styles.chipActiveText,
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.footer}>
            {project && onDelete ? (
              <TouchableOpacity
                onPress={() => {
                  onDelete();
                  onClose();
                }}
              >
                <Text style={styles.delete}>删除项目</Text>
              </TouchableOpacity>
            ) : (
              <View />
            )}
            <TouchableOpacity
              style={[styles.saveBtn, !name.trim() && { opacity: 0.5 }]}
              disabled={!name.trim()}
              onPress={handleSave}
            >
              <Text style={styles.saveText}>{project ? '保存设置' : '创建项目'}</Text>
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
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  close: { fontSize: 14, color: '#64748b' },
  label: { fontSize: 12, fontWeight: '600', color: '#475569', marginTop: 12, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dot: { width: 26, height: 26, borderRadius: 13 },
  dotActive: { borderWidth: 3, borderColor: '#0f172a' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  chipActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  chipText: { fontSize: 12, color: '#334155' },
  chipActiveText: { color: '#ffffff' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 22,
  },
  delete: { color: '#dc2626', fontSize: 13, fontWeight: '600' },
  saveBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  saveText: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
});

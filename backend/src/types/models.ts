export type ActionMode = 'parallel' | 'sequential';
export type ProjectStatus = 'active' | 'on_hold' | 'completed';

export interface UserRecord {
  id: string;
  username: string;
  password_hash: string;
  created_at: number;
  is_deleted: number;
  updated_at: number;
}

export interface ProjectRecord {
  id: string;
  user_id: string;
  name: string;
  color: string | null;
  type: ActionMode;
  status: ProjectStatus;
  review_interval: number | null;
  last_reviewed_at: number | null;
  order_val: string | null;
  is_deleted: number;
  updated_at: number;
  created_at: number;
}

export interface TaskRecord {
  id: string;
  user_id: string;
  project_id: string | null;
  parent_id: string | null;
  content: string;
  description: string | null;
  type: ActionMode | null;
  priority: number;
  flagged: number;
  defer_date: number | null;
  due_date: number | null;
  reminder_time: number | null;
  repeat_rule: string | null;
  status: number;
  completed_at: number | null;
  order_val: string | null;
  is_deleted: number;
  updated_at: number;
  created_at: number;
}

export interface TagRecord {
  id: string;
  user_id: string;
  name: string;
  color: string | null;
  is_deleted: number;
  updated_at: number;
}

export interface TaskTagRecord {
  task_id: string;
  tag_id: string;
  is_deleted: number;
  updated_at: number;
}

export interface SyncPushPayload {
  projects?: Partial<ProjectRecord>[];
  tasks?: Partial<TaskRecord>[];
  tags?: Partial<TagRecord>[];
  task_tags?: Partial<TaskTagRecord>[];
}

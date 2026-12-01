export type ActionMode = 'parallel' | 'sequential';
export type ProjectStatus = 'active' | 'on_hold' | 'completed';

export interface AuthUser {
  id: string;
  username: string;
}

export interface Project {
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

export interface Task {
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
  status: number; // 0 = incomplete, 1 = completed
  completed_at: number | null;
  order_val: string | null;
  is_deleted: number;
  updated_at: number;
  created_at: number;
}

export interface Tag {
  id: string;
  user_id: string;
  name: string;
  color: string | null;
  is_deleted: number;
  updated_at: number;
}

export interface TaskTag {
  task_id: string;
  tag_id: string;
  is_deleted: number;
  updated_at: number;
}

export interface SyncPullResponse {
  projects: Project[];
  tasks: Task[];
  tags: Tag[];
  task_tags: TaskTag[];
  server_timestamp: number;
}

export interface SyncPushPayload {
  projects?: Project[];
  tasks?: Task[];
  tags?: Tag[];
  task_tags?: TaskTag[];
}

export interface LocalSnapshot {
  projects: Project[];
  tasks: Task[];
  tags: Tag[];
  task_tags: TaskTag[];
  lastSyncAt: number;
  dirty: {
    projects: Record<string, Project>;
    tasks: Record<string, Task>;
    tags: Record<string, Tag>;
    task_tags: Record<string, TaskTag>;
  };
}

import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const dbPath = process.env.DB_PATH || path.resolve(__dirname, '../data/vesta.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);

// Enable WAL mode for better concurrency & safe backups, and enforce foreign keys
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const SCHEMA_VERSION = 2;

function hasColumn(tableName: string, columnName: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  return cols.some((col) => col.name === columnName);
}

function addColumnIfMissing(tableName: string, columnName: string, definition: string) {
  if (!hasColumn(tableName, columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
}

export const initializeDatabase = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE,
      password_hash TEXT,
      created_at INTEGER,
      is_deleted INTEGER DEFAULT 0,
      updated_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT,
      color TEXT,
      type TEXT DEFAULT 'parallel',
      status TEXT DEFAULT 'active',
      review_interval INTEGER DEFAULT 7,
      last_reviewed_at INTEGER,
      order_val TEXT,
      is_deleted INTEGER DEFAULT 0,
      updated_at INTEGER,
      created_at INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      project_id TEXT,
      parent_id TEXT,
      content TEXT,
      description TEXT,
      type TEXT,
      priority INTEGER DEFAULT 1,
      flagged INTEGER DEFAULT 0,
      defer_date INTEGER,
      due_date INTEGER,
      reminder_time INTEGER,
      repeat_rule TEXT,
      status INTEGER DEFAULT 0,
      completed_at INTEGER,
      order_val TEXT,
      is_deleted INTEGER DEFAULT 0,
      updated_at INTEGER,
      created_at INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (project_id) REFERENCES projects(id),
      FOREIGN KEY (parent_id) REFERENCES tasks(id)
    );

    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT,
      color TEXT,
      is_deleted INTEGER DEFAULT 0,
      updated_at INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS task_tags (
      task_id TEXT,
      tag_id TEXT,
      is_deleted INTEGER DEFAULT 0,
      updated_at INTEGER,
      PRIMARY KEY (task_id, tag_id),
      FOREIGN KEY (task_id) REFERENCES tasks(id),
      FOREIGN KEY (tag_id) REFERENCES tags(id)
    );
  `);

  const currentVersion = db.pragma('user_version', { simple: true }) as number;
  if (currentVersion < SCHEMA_VERSION) {
    // Idempotent column migrations for databases upgraded from V1
    addColumnIfMissing('projects', 'type', "TEXT DEFAULT 'parallel'");
    addColumnIfMissing('projects', 'status', "TEXT DEFAULT 'active'");
    addColumnIfMissing('projects', 'review_interval', 'INTEGER DEFAULT 7');
    addColumnIfMissing('projects', 'last_reviewed_at', 'INTEGER');

    addColumnIfMissing('tasks', 'type', 'TEXT');
    addColumnIfMissing('tasks', 'flagged', 'INTEGER DEFAULT 0');
    addColumnIfMissing('tasks', 'defer_date', 'INTEGER');
    addColumnIfMissing('tasks', 'repeat_rule', 'TEXT');
    addColumnIfMissing('tasks', 'completed_at', 'INTEGER');

    db.pragma(`user_version = ${SCHEMA_VERSION}`);
  }

  console.log(`Vesta database initialized at ${dbPath} (schema v${SCHEMA_VERSION}).`);
};

initializeDatabase();

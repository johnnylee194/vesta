import * as SQLite from 'expo-sqlite';

const SCHEMA_VERSION = 2;
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function hasColumn(
  db: SQLite.SQLiteDatabase,
  tableName: string,
  columnName: string
): Promise<boolean> {
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${tableName})`);
  return cols.some((c) => c.name === columnName);
}

async function addColumnIfMissing(
  db: SQLite.SQLiteDatabase,
  tableName: string,
  columnName: string,
  definition: string
) {
  if (!(await hasColumn(db, tableName, columnName))) {
    await db.execAsync(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition};`);
  }
}

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = initializeDatabase();
  }
  return dbPromise;
}

export async function initializeDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('vesta.db');

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS sync_meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS dirty_queue (
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (entity_type, entity_id)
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
      created_at INTEGER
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
      FOREIGN KEY (project_id) REFERENCES projects(id),
      FOREIGN KEY (parent_id) REFERENCES tasks(id)
    );

    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT,
      color TEXT,
      is_deleted INTEGER DEFAULT 0,
      updated_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS task_tags (
      task_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      is_deleted INTEGER DEFAULT 0,
      updated_at INTEGER,
      PRIMARY KEY (task_id, tag_id),
      FOREIGN KEY (task_id) REFERENCES tasks(id),
      FOREIGN KEY (tag_id) REFERENCES tags(id)
    );
  `);

  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion < SCHEMA_VERSION) {
    await addColumnIfMissing(db, 'projects', 'type', "TEXT DEFAULT 'parallel'");
    await addColumnIfMissing(db, 'projects', 'status', "TEXT DEFAULT 'active'");
    await addColumnIfMissing(db, 'projects', 'review_interval', 'INTEGER DEFAULT 7');
    await addColumnIfMissing(db, 'projects', 'last_reviewed_at', 'INTEGER');

    await addColumnIfMissing(db, 'tasks', 'type', 'TEXT');
    await addColumnIfMissing(db, 'tasks', 'flagged', 'INTEGER DEFAULT 0');
    await addColumnIfMissing(db, 'tasks', 'defer_date', 'INTEGER');
    await addColumnIfMissing(db, 'tasks', 'repeat_rule', 'TEXT');
    await addColumnIfMissing(db, 'tasks', 'completed_at', 'INTEGER');

    // Align legacy task_tags table (which had a single id PK) to composite PK (task_id, tag_id)
    if (await hasColumn(db, 'task_tags', 'id')) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS task_tags_v2 (
          task_id TEXT NOT NULL,
          tag_id TEXT NOT NULL,
          is_deleted INTEGER DEFAULT 0,
          updated_at INTEGER,
          PRIMARY KEY (task_id, tag_id),
          FOREIGN KEY (task_id) REFERENCES tasks(id),
          FOREIGN KEY (tag_id) REFERENCES tags(id)
        );
        INSERT OR REPLACE INTO task_tags_v2 (task_id, tag_id, is_deleted, updated_at)
        SELECT task_id, tag_id, COALESCE(is_deleted, 0), COALESCE(updated_at, 0)
        FROM task_tags
        WHERE task_id IS NOT NULL AND tag_id IS NOT NULL;
        DROP TABLE task_tags;
        ALTER TABLE task_tags_v2 RENAME TO task_tags;
      `);
    }

    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  }

  return db;
}

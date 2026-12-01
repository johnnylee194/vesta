import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../database';
import { UserRecord } from '../types/models';
import { hashPassword, verifyPassword } from '../utils/password';

export const getJwtSecret = (): string => {
  return process.env.JWT_SECRET || 'vesta-dev-secret-change-in-production';
};

export const getOwnerUsername = (): string => {
  return (process.env.VESTA_OWNER_USERNAME || 'owner').trim();
};

export const getOwnerPassword = (): string => {
  return process.env.VESTA_OWNER_PASSWORD || 'vesta-local';
};

export const ensureOwnerAccount = (): UserRecord => {
  const username = getOwnerUsername();
  const password = getOwnerPassword();
  const now = Date.now();

  if (process.env.NODE_ENV === 'production' && password === 'vesta-local') {
    console.warn('[Vesta] Warning: Using default VESTA_OWNER_PASSWORD in production. Please set a strong password in .env.');
  }

  const existing = db
    .prepare('SELECT * FROM users WHERE username = ? AND is_deleted = 0')
    .get(username) as UserRecord | undefined;

  if (existing) {
    if (!verifyPassword(password, existing.password_hash)) {
      const nextHash = hashPassword(password);
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        nextHash,
        now,
        existing.id
      );
      console.log(`[Vesta] Owner password synced from environment for "${username}".`);
      return { ...existing, password_hash: nextHash, updated_at: now };
    }
    return existing;
  }

  const id = uuidv4();
  const passwordHash = hashPassword(password);
  db.prepare(
    'INSERT INTO users (id, username, password_hash, created_at, is_deleted, updated_at) VALUES (?, ?, ?, ?, 0, ?)'
  ).run(id, username, passwordHash, now, now);

  console.log(`[Vesta] Initialized single-owner account "${username}" (id: ${id}).`);
  return {
    id,
    username,
    password_hash: passwordHash,
    created_at: now,
    is_deleted: 0,
    updated_at: now,
  };
};

export const authService = {
  login: (usernameInput: string | undefined, password: string) => {
    const username = (usernameInput?.trim() || getOwnerUsername());
    const user = db
      .prepare('SELECT * FROM users WHERE username = ? AND is_deleted = 0')
      .get(username) as UserRecord | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      return null;
    }

    const token = jwt.sign(
      { id: user.id, username: user.username },
      getJwtSecret(),
      { expiresIn: '30d' }
    );

    return {
      token,
      user: {
        id: user.id,
        username: user.username,
      },
    };
  },

  getUserById: (userId: string) => {
    const user = db
      .prepare('SELECT id, username, created_at FROM users WHERE id = ? AND is_deleted = 0')
      .get(userId) as { id: string; username: string; created_at: number } | undefined;
    return user || null;
  },
};

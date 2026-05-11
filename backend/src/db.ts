import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { config } from './config';

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    const dir = path.dirname(config.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    db = new Database(config.dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    migrate(db);
  }
  return db;
}

function migrate(db: Database.Database): void {
  // Run non-idempotent ALTERs separately with error suppression
  try { db.exec(`ALTER TABLE conversations ADD COLUMN specialist_id TEXT`); } catch { /* already exists */ }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id          TEXT PRIMARY KEY,
      username    TEXT NOT NULL UNIQUE,
      password    TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id               TEXT PRIMARY KEY,
      user_id          TEXT NOT NULL,
      title            TEXT NOT NULL DEFAULT 'New conversation',
      source           TEXT NOT NULL DEFAULT 'web',
      telegram_chat_id TEXT,
      specialist_id    TEXT,
      created_at       TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id              TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role            TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
      content         TEXT NOT NULL,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    );

    -- Consult sessions: one parent links many specialist sub-sessions
    CREATE TABLE IF NOT EXISTS consult_sessions (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL,
      query       TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS consult_results (
      id                TEXT PRIMARY KEY,
      consult_session_id TEXT NOT NULL,
      specialist_id     TEXT NOT NULL,
      content           TEXT NOT NULL DEFAULT '',
      status            TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','streaming','done','error')),
      error             TEXT,
      created_at        TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (consult_session_id) REFERENCES consult_sessions(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id);
    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_consult_results_session ON consult_results(consult_session_id);
  `);
}

// --- User queries ---

export function getUserByUsername(username: string) {
  return getDb()
    .prepare('SELECT * FROM users WHERE username = ?')
    .get(username) as { id: string; username: string; password: string } | undefined;
}

export function createUser(id: string, username: string, hashedPassword: string): void {
  getDb()
    .prepare('INSERT INTO users (id, username, password) VALUES (?, ?, ?)')
    .run(id, username, hashedPassword);
}

export function userExists(): boolean {
  const row = getDb().prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  return row.count > 0;
}

// --- Conversation queries ---

export function getConversations(userId: string) {
  return getDb()
    .prepare(
      `SELECT id, title, source, created_at, updated_at
       FROM conversations WHERE user_id = ?
       ORDER BY updated_at DESC LIMIT 100`,
    )
    .all(userId) as Array<{
    id: string;
    title: string;
    source: string;
    created_at: string;
    updated_at: string;
  }>;
}

export function getConversation(id: string, userId: string) {
  return getDb()
    .prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?')
    .get(id, userId) as
    | { id: string; user_id: string; title: string; source: string; telegram_chat_id: string | null }
    | undefined;
}

export function createConversation(
  id: string,
  userId: string,
  title: string,
  source = 'web',
  telegramChatId?: string,
): void {
  getDb()
    .prepare(
      'INSERT INTO conversations (id, user_id, title, source, telegram_chat_id) VALUES (?, ?, ?, ?, ?)',
    )
    .run(id, userId, title, source, telegramChatId ?? null);
}

export function updateConversationTitle(id: string, title: string): void {
  getDb()
    .prepare(`UPDATE conversations SET title = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(title, id);
}

export function touchConversation(id: string): void {
  getDb()
    .prepare(`UPDATE conversations SET updated_at = datetime('now') WHERE id = ?`)
    .run(id);
}

export function deleteConversation(id: string, userId: string): void {
  getDb()
    .prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?')
    .run(id, userId);
}

export function findConversationByTelegramChat(telegramChatId: string) {
  return getDb()
    .prepare('SELECT * FROM conversations WHERE telegram_chat_id = ? ORDER BY updated_at DESC LIMIT 1')
    .get(telegramChatId) as { id: string; user_id: string } | undefined;
}

// --- Message queries ---

export function getMessages(conversationId: string) {
  return getDb()
    .prepare(
      `SELECT id, role, content, created_at
       FROM messages WHERE conversation_id = ?
       ORDER BY created_at ASC`,
    )
    .all(conversationId) as Array<{
    id: string;
    role: string;
    content: string;
    created_at: string;
  }>;
}

export function addMessage(
  id: string,
  conversationId: string,
  role: 'user' | 'assistant' | 'system',
  content: string,
): void {
  getDb()
    .prepare('INSERT INTO messages (id, conversation_id, role, content) VALUES (?, ?, ?, ?)')
    .run(id, conversationId, role, content);
}

// --- Specialist conversation queries ---

export function createSpecialistConversation(
  id: string,
  userId: string,
  specialistId: string,
  title: string,
): void {
  getDb()
    .prepare(
      'INSERT INTO conversations (id, user_id, title, source, specialist_id) VALUES (?, ?, ?, ?, ?)',
    )
    .run(id, userId, title, 'specialist', specialistId);
}

export function getSpecialistConversations(userId: string, specialistId: string) {
  return getDb()
    .prepare(
      `SELECT id, title, specialist_id, created_at, updated_at
       FROM conversations
       WHERE user_id = ? AND specialist_id = ?
       ORDER BY updated_at DESC LIMIT 50`,
    )
    .all(userId, specialistId) as Array<{
    id: string;
    title: string;
    specialist_id: string;
    created_at: string;
    updated_at: string;
  }>;
}

// --- Consult session queries ---

export interface ConsultResult {
  id: string;
  consult_session_id: string;
  specialist_id: string;
  content: string;
  status: 'pending' | 'streaming' | 'done' | 'error';
  error: string | null;
  created_at: string;
}

export function createConsultSession(id: string, userId: string, query: string): void {
  getDb()
    .prepare('INSERT INTO consult_sessions (id, user_id, query) VALUES (?, ?, ?)')
    .run(id, userId, query);
}

export function createConsultResult(
  id: string,
  consultSessionId: string,
  specialistId: string,
): void {
  getDb()
    .prepare(
      'INSERT INTO consult_results (id, consult_session_id, specialist_id) VALUES (?, ?, ?)',
    )
    .run(id, consultSessionId, specialistId);
}

export function updateConsultResult(
  id: string,
  content: string,
  status: ConsultResult['status'],
  error?: string,
): void {
  getDb()
    .prepare('UPDATE consult_results SET content = ?, status = ?, error = ? WHERE id = ?')
    .run(content, status, error ?? null, id);
}

export function getConsultResults(consultSessionId: string): ConsultResult[] {
  return getDb()
    .prepare('SELECT * FROM consult_results WHERE consult_session_id = ? ORDER BY specialist_id')
    .all(consultSessionId) as ConsultResult[];
}

export function getConsultSession(id: string, userId: string) {
  return getDb()
    .prepare('SELECT * FROM consult_sessions WHERE id = ? AND user_id = ?')
    .get(id, userId) as { id: string; user_id: string; query: string } | undefined;
}

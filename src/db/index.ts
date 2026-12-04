import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

export type AppDatabase = ReturnType<typeof drizzle<typeof schema>>;

export type DatabaseContext = {
  client: Database.Database;
  db: AppDatabase;
  close: () => void;
};

function ensureSchema(client: Database.Database): void {
  const currentVersion = Number(client.pragma('user_version', { simple: true }));
  if (currentVersion >= 1) return;

  const migrate = client.transaction(() => {
    client.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS profiles (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        headline TEXT NOT NULL DEFAULT '',
        location TEXT NOT NULL DEFAULT '',
        about TEXT NOT NULL DEFAULT '',
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL CHECK (length(trim(body)) > 0),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS posts_author_id_idx ON posts(author_id);
      CREATE INDEX IF NOT EXISTS posts_feed_idx ON posts(created_at, id);
    `);
    client.pragma('user_version = 1');
  });
  migrate();
}

export function createDatabase(databasePath: string): DatabaseContext {
  const resolvedPath = databasePath === ':memory:' ? databasePath : resolve(databasePath);
  if (resolvedPath !== ':memory:') mkdirSync(dirname(resolvedPath), { recursive: true });

  const client = new Database(resolvedPath);
  client.pragma('foreign_keys = ON');
  client.pragma('busy_timeout = 5000');
  ensureSchema(client);

  return {
    client,
    db: drizzle(client, { schema }),
    close: () => client.close(),
  };
}

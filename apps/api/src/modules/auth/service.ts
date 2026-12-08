import type { FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { unauthenticated } from '../../plugins/errors.ts';
import { hashPassword, verifyPassword } from './password.ts';

// Dummy hash used when the username is not found, so we still spend time in
// argon2.verify and avoid timing leakage that reveals whether a user exists.
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$kSSl01xpflPLBI01MvrHHA$cp7WBF1CEdrsN+u10wWTA1bhKXNZKhU+ymMKXTfLBBs';
import {
  createSessionToken,
  hashSessionToken,
  SESSION_COOKIE,
  SESSION_TTL_MS,
} from './session.ts';

export interface AuthUser {
  sessionId: number;
  username: string;
  userId: number;
}

export async function verifyLogin(
  pool: Pool,
  username: string,
  password: string,
): Promise<{ username: string; userId: number } | null> {
  const result = await pool.query<{ id: number; username: string; password_hash: string }>(
    'SELECT id, username, password_hash FROM app_users WHERE username = $1 LIMIT 1',
    [username],
  );
  const user = result.rows[0];
  const passwordHash = user ? user.password_hash : DUMMY_PASSWORD_HASH;
  const valid = await verifyPassword(passwordHash, password);
  if (!user) return null;
  return valid ? { username: user.username, userId: user.id } : null;
}

export async function createSession(pool: Pool, userId: number): Promise<string> {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await pool.query(
    `INSERT INTO auth_sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [userId, hashSessionToken(token), expiresAt],
  );
  return token;
}

export async function getSessionUser(request: FastifyRequest): Promise<AuthUser | null> {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) return null;

  const pool = (request.server as FastifyRequest['server'] & { pool: Pool }).pool;
  const result = await pool.query<{ session_id: number; user_id: number; username: string }>(
    `SELECT s.id AS session_id, u.id AS user_id, u.username
     FROM auth_sessions s
     JOIN app_users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
     LIMIT 1`,
    [hashSessionToken(token)],
  );
  const row = result.rows[0];
  return row
    ? { sessionId: row.session_id, userId: row.user_id, username: row.username }
    : null;
}

export async function requireAuth(request: FastifyRequest): Promise<AuthUser> {
  const user = await getSessionUser(request);
  if (!user) throw unauthenticated();
  return user;
}

export async function revokeSession(pool: Pool, sessionId: number): Promise<void> {
  await pool.query('UPDATE auth_sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL', [sessionId]);
}

export async function changePassword(pool: Pool, userId: number, currentPassword: string, newPassword: string): Promise<void> {
  const result = await pool.query<{ password_hash: string }>(
    'SELECT password_hash FROM app_users WHERE id = $1 LIMIT 1',
    [userId],
  );
  const user = result.rows[0];
  if (!user || !(await verifyPassword(user.password_hash, currentPassword))) {
    throw unauthenticated();
  }

  const passwordHash = await hashPassword(newPassword);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE app_users SET password_hash = $1, password_updated_at = NOW() WHERE id = $2', [passwordHash, userId]);
    await client.query('UPDATE auth_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}



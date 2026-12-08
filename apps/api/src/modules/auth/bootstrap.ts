import type { Pool } from 'pg';
import { hashPassword } from './password.ts';

export async function bootstrapAdmin(pool: Pool): Promise<void> {
  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password) return;

  const existing = await pool.query('SELECT id FROM app_users WHERE username = $1 LIMIT 1', [username]);
  if (existing.rowCount && existing.rowCount > 0) return;

  const passwordHash = await hashPassword(password);
  await pool.query(
    `INSERT INTO app_users (username, password_hash, password_updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (username) DO NOTHING`,
    [username, passwordHash],
  );
}

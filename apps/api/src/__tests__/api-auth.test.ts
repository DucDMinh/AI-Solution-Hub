import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { hashPassword } from '../modules/auth/password.ts';
import { createMockPool, emptyResult, rowsResult, type MockHandler } from './mock-pool.ts';

const ADMIN_USER = { id: 1, username: 'admin', password_hash: '' };
const SESSION_ROW = { session_id: 42, user_id: 1, username: 'admin' };

async function appWithPool(handler: MockHandler) {
  const { pool, calls } = createMockPool(handler);
  const app = await buildApp({ pool });
  return { app, calls };
}

describe('auth integration (recording pool)', () => {
  it('login success sets cookie HttpOnly/SameSite=Lax/Max-Age=604800 and records session INSERT', async () => {
    const passwordHash = await hashPassword('correct-password');
    const { app, calls } = await appWithPool((sql) => {
      if (sql.includes('FROM app_users WHERE username')) {
        return rowsResult([{ ...ADMIN_USER, password_hash: passwordHash }]);
      }
      if (sql.includes('INSERT INTO auth_sessions')) return { rows: [], rowCount: 1 };
      return emptyResult();
    });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { username: 'admin', password: 'correct-password' },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ data: { authenticated: true, user: { username: 'admin' } } });

      const cookie = String(response.headers['set-cookie']);
      expect(cookie).toContain('aih_session=');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Max-Age=604800');
      expect(cookie).not.toContain('Secure'); // Secure chỉ ở production

      const insert = calls.find((c) => c.sql.includes('INSERT INTO auth_sessions'));
      expect(insert?.params[0]).toBe(1); // userId
      expect(typeof insert?.params[1]).toBe('string'); // token_hash, không lưu raw token
    } finally {
      await app.close();
    }
  });

  it('login returns identical generic 401 for unknown user and wrong password', async () => {
    const otherHash = await hashPassword('some-other-password');
    const { app } = await appWithPool((sql) => {
      if (sql.includes('FROM app_users WHERE username')) {
        return rowsResult([{ ...ADMIN_USER, password_hash: otherHash }]);
      }
      return emptyResult();
    });
    try {
      const wrongPass = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { username: 'admin', password: 'wrong-password' },
      });
      const unknownUser = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { username: 'nonexistent', password: 'anything' },
      });
      expect(wrongPass.statusCode).toBe(401);
      expect(unknownUser.statusCode).toBe(401);
      expect(JSON.stringify(wrongPass.json())).toBe(JSON.stringify(unknownUser.json()));
    } finally {
      await app.close();
    }
  });

  it('logout records UPDATE auth_sessions SET revoked_at with session id and returns 204', async () => {
    const { app, calls } = await appWithPool((sql) => {
      if (sql.includes('SELECT s.id AS session_id')) return rowsResult([SESSION_ROW]);
      if (sql.includes('UPDATE auth_sessions SET revoked_at')) return { rows: [], rowCount: 1 };
      return emptyResult();
    });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/logout',
        headers: { cookie: 'aih_session=valid-token' },
      });
      expect(response.statusCode).toBe(204);
      const revoke = calls.find((c) => c.sql.includes('UPDATE auth_sessions SET revoked_at'));
      expect(revoke, 'logout phải ghi nhận lệnh revoke session').toBeDefined();
      expect(revoke?.params).toEqual([42]);
    } finally {
      await app.close();
    }
  });

  it('change-password runs BEGIN → UPDATE hash → revoke-all → COMMIT in order and returns 204', async () => {
    const currentHash = await hashPassword('current-password');
    const { app, calls } = await appWithPool((sql) => {
      if (sql.includes('SELECT s.id AS session_id')) return rowsResult([SESSION_ROW]);
      if (sql.includes('SELECT password_hash FROM app_users WHERE id')) {
        return rowsResult([{ password_hash: currentHash }]);
      }
      return { rows: [], rowCount: 1 };
    });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/change-password',
        headers: { cookie: 'aih_session=valid-token' },
        payload: { currentPassword: 'current-password', newPassword: 'new-password-123' },
      });
      expect(response.statusCode).toBe(204);

      const sqls = calls.map((c) => c.sql);
      const idxBegin = sqls.findIndex((s) => s === 'BEGIN');
      const idxUpdateHash = sqls.findIndex((s) => s.includes('UPDATE app_users SET password_hash'));
      const idxRevokeAll = sqls.findIndex(
        (s) => s.includes('UPDATE auth_sessions SET revoked_at') && s.includes('WHERE user_id'),
      );
      const idxCommit = sqls.findIndex((s) => s === 'COMMIT');
      expect(idxBegin).toBeGreaterThanOrEqual(0);
      expect(idxUpdateHash).toBeGreaterThan(idxBegin);
      expect(idxRevokeAll).toBeGreaterThan(idxUpdateHash);
      expect(idxCommit).toBeGreaterThan(idxRevokeAll);
      expect(calls[idxRevokeAll]?.params).toEqual([1]); // revoke mọi session của user 1
    } finally {
      await app.close();
    }
  });

  it('change-password with wrong current password → 401 and no BEGIN issued', async () => {
    const currentHash = await hashPassword('current-password');
    const { app, calls } = await appWithPool((sql) => {
      if (sql.includes('SELECT s.id AS session_id')) return rowsResult([SESSION_ROW]);
      if (sql.includes('SELECT password_hash FROM app_users WHERE id')) {
        return rowsResult([{ password_hash: currentHash }]);
      }
      return { rows: [], rowCount: 1 };
    });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/change-password',
        headers: { cookie: 'aih_session=valid-token' },
        payload: { currentPassword: 'WRONG-password', newPassword: 'new-password-123' },
      });
      expect(response.statusCode).toBe(401);
      expect(calls.some((c) => c.sql === 'BEGIN')).toBe(false);
      expect(calls.some((c) => c.sql.includes('UPDATE app_users SET password_hash'))).toBe(false);
    } finally {
      await app.close();
    }
  });
});

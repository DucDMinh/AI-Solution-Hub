import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { ChangePasswordSchema, LoginSchema } from '@aih/contracts';
import { ApiError, ok } from '../../plugins/errors.ts';
import {
  changePassword,
  createSession,
  getSessionUser,
  requireAuth,
  revokeSession,
  verifyLogin,
} from './service.ts';
import { SESSION_COOKIE, sessionCookieOptions } from './session.ts';

function clearSessionCookie(reply: FastifyReply): void {
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
}

const routes: FastifyPluginAsync = async (app) => {
  app.post('/api/auth/login', async (request, reply) => {
    const body = LoginSchema.parse(request.body);
    const pool = (app as typeof app & { pool: Pool }).pool;
    const user = await verifyLogin(pool, body.username, body.password);
    if (!user) {
      throw new ApiError(401, 'UNAUTHENTICATED', 'Thông tin đăng nhập không hợp lệ.');
    }
    const token = await createSession(pool, user.userId);
    reply.setCookie(SESSION_COOKIE, token, sessionCookieOptions());
    return ok({ authenticated: true, user: { username: user.username } });
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const user = await requireAuth(request);
    const pool = (app as typeof app & { pool: Pool }).pool;
    await revokeSession(pool, user.sessionId);
    clearSessionCookie(reply);
    return reply.status(204).send();
  });

  app.get('/api/auth/session', async (request) => {
    const user = await getSessionUser(request);
    return ok(user ? { authenticated: true, user: { username: user.username } } : { authenticated: false, user: null });
  });

  app.post('/api/auth/change-password', async (request, reply) => {
    const user = await requireAuth(request);
    const body = ChangePasswordSchema.parse(request.body);
    const pool = (app as typeof app & { pool: Pool }).pool;
    await changePassword(pool, user.userId, body.currentPassword, body.newPassword);
    clearSessionCookie(reply);
    return reply.status(204).send();
  });

};

export default routes;

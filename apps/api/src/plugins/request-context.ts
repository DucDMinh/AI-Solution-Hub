import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ApiError } from './errors.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function configuredOrigins(): string[] {
  const extra = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.APP_ORIGIN,
    ...(process.env.CORS_ORIGIN ?? '').split(','),
  ];
  return extra.map((value) => value?.trim()).filter((value): value is string => Boolean(value));
}

function sameOrigin(request: FastifyRequest): string[] {
  const host = request.headers.host;
  if (!host) return [];
  const protocol = request.headers['x-forwarded-proto'] ?? request.protocol;
  return [`${String(protocol).split(',')[0]?.trim() ?? request.protocol}://${host}`];
}

function originAllowed(request: FastifyRequest, origin: string): boolean {
  let normalizedOrigin: string;
  try {
    normalizedOrigin = new URL(origin).origin;
  } catch {
    throw new ApiError(403, 'ORIGIN_DENIED', 'Origin không hợp lệ.');
  }
  const allowed = [...configuredOrigins(), ...sameOrigin(request)].map((value) => {
    try { return new URL(value).origin; } catch { return value; }
  });
  return allowed.includes(normalizedOrigin);
}

export async function registerRequestContext(app: FastifyInstance): Promise<void> {
  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  app.addHook('onRequest', async (request) => {
    if (SAFE_METHODS.has(request.method)) return;
    if (!request.url.startsWith('/api/')) return;
    const origin = request.headers.origin;
    if (!origin) return; // non-browser clients; browser mutations normally send Origin; SameSite=Lax still applies.
    if (!originAllowed(request, origin)) {
      throw new ApiError(403, 'ORIGIN_DENIED', 'Origin không được phép cho mutation.');
    }
  });
}

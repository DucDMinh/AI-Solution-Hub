import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import autoload from '@fastify/autoload';
import type { FastifyInstance } from 'fastify';

const here = dirname(fileURLToPath(import.meta.url));

function isProductionEnv(): boolean {
  return process.env.NODE_ENV === 'production';
}

// Môi trường dev/test (tsx/vitest) chỉ có file nguồn `.ts`; môi trường production
// build (dist) chỉ có artifact `.js`. Mỗi môi trường nạp đúng 1 loại artifact, nên
// không bao giờ double-registration cùng 1 route cho dù cả hai cùng tồn tại (mixed).
const TARGET_SUFFIX = isProductionEnv() ? 'routes.js' : 'routes.ts';

export async function registerAutoload(app: FastifyInstance, dir?: string): Promise<void> {
  await app.register(autoload, {
    dir: dir ?? join(here, '..', 'modules'),
    matchFilter: (path: string) => {
      const base = path.replace(/\\/g, '/').split('/').pop() ?? '';
      return base === TARGET_SUFFIX;
    },
    dirNameRoutePrefix: false,
  });
}

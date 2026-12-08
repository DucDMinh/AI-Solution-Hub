import { readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import autoload from '@fastify/autoload';
import type { FastifyInstance } from 'fastify';

const here = dirname(fileURLToPath(import.meta.url));
const ROUTE_FILE = /^routes\.(ts|js)$/;

async function countRouteFiles(dir: string): Promise<number> {
  let total = 0;
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (entry.isDirectory()) {
      total += await countRouteFiles(join(dir, entry.name));
    } else if (ROUTE_FILE.test(entry.name)) {
      total += 1;
    }
  }
  return total;
}

export async function registerAutoload(app: FastifyInstance, dir?: string): Promise<void> {
  // Production runtime là tsx chạy source `.ts` (xem apps/api/package.json `start`),
  // dev/test cũng vậy; artifact `.js` (nếu build) dùng cùng cơ chế. Chấp nhận cả hai
  // suffix để không phụ thuộc NODE_ENV, nhưng fail-fast khi 0 module: autoload của
  // Fastify không throw với thư mục rỗng nên thiếu routes sẽ là silent failure.
  const modulesDir = dir ?? join(here, '..', 'modules');
  const routeCount = await countRouteFiles(modulesDir);
  if (routeCount === 0) {
    throw new Error(`Không tìm thấy module route nào trong ${modulesDir} (mong đợi routes.ts/routes.js).`);
  }
  await app.register(autoload, {
    dir: modulesDir,
    matchFilter: (path: string) => {
      const base = path.replace(/\\/g, '/').split('/').pop() ?? '';
      return ROUTE_FILE.test(base);
    },
    dirNameRoutePrefix: false,
  });
}

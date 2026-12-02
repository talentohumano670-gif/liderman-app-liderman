import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config, assertProductionConfig } from './config.ts';
import { migrate } from './migrate.ts';
import { authRoutes } from './auth.ts';
import { apiRoutes } from './routes.ts';
import { liderbotRoutes } from './liderbot.ts';

export async function buildApp() {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL || 'info' }, bodyLimit: 5 * 1024 * 1024, trustProxy: true });
  await app.register(rateLimit, { global: false });
  if (config.corsOrigin) await app.register(cors, { origin: config.corsOrigin.split(',') });
  await app.register(jwt, { secret: config.jwtSecret });
  await app.register(authRoutes);
  await app.register(apiRoutes);
  await app.register(liderbotRoutes);

  const dir = config.staticDir && resolve(config.staticDir);
  if (dir && existsSync(dir)) {
    await app.register(fastifyStatic, {
      root: dir,
      setHeaders: (res, path) => {
        // The service worker and HTML must always be revalidated so updates reach phones.
        if (/(sw\.js|\.html|manifest\.webmanifest)$/.test(path)) res.header('Cache-Control', 'no-cache');
        else if (path.includes('/assets/')) res.header('Cache-Control', 'public, max-age=31536000, immutable');
      },
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'No encontrado' });
      return reply.sendFile(req.url.startsWith('/app') ? 'app.html' : 'index.html');
    });
  }
  return app;
}

async function main() {
  assertProductionConfig();
  await migrate();
  const app = await buildApp();
  await app.listen({ port: config.port, host: config.host });
}

main().catch(err => { console.error(err); process.exit(1); });

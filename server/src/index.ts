import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import helmet from '@fastify/helmet';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config, assertProductionConfig } from './config.ts';
import { migrate } from './migrate.ts';
import { authRoutes } from './auth.ts';
import { apiRoutes } from './routes.ts';
import { liderbotRoutes } from './liderbot.ts';
import { pushRoutes } from './push.ts';

export async function buildApp() {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL || 'info' }, bodyLimit: 5 * 1024 * 1024, trustProxy: true });
  // Per-IP request limit for the whole API (abuse / brute force / scraping). Static files are not counted.
  await app.register(rateLimit, {
    global: true,
    max: Number(process.env.RATE_LIMIT_PER_MIN || 600),
    timeWindow: '1 minute',
    allowList: req => !req.url.startsWith('/api/') || req.url.startsWith('/api/health'),
    errorResponseBuilder: () => ({ statusCode: 429, error: 'Demasiadas solicitudes. Espere un momento e intente de nuevo.' }),
  });
  // Security headers (OWASP A02): CSP, HSTS, X-Frame-Options, no sniffing, referrer policy.
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"], // React inline styles
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org', 'https://server.arcgisonline.com'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        workerSrc: ["'self'"],
        manifestSrc: ["'self'"],
        mediaSrc: ["'self'", 'blob:'],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
    hsts: { maxAge: 31536000, includeSubDomains: true },
  });
  // Never expose stack traces to clients (OWASP A10).
  app.setErrorHandler((error, req, reply) => {
    req.log.error(error);
    const err = error as { statusCode?: number; message?: string };
    const status = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    reply.code(status).send({ error: status === 500 ? 'Error interno del servidor' : err.message || 'Solicitud inválida' });
  });
  // The Android app (Capacitor WebView) runs on https://localhost; browsers use the same origin.
  const origins = ['https://localhost', 'capacitor://localhost', ...config.corsOrigin.split(',').map(s => s.trim()).filter(Boolean)];
  await app.register(cors, { origin: origins });
  await app.register(jwt, { secret: config.jwtSecret });
  await app.register(authRoutes);
  await app.register(apiRoutes);
  await app.register(liderbotRoutes);
  await app.register(pushRoutes);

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

import { fileURLToPath } from 'node:url';
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(err => { console.error(err); process.exit(1); });
}

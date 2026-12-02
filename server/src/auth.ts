import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { findById, findByUsername, isAdmin, verifyPassword, toSocUser } from './users.ts';
import type { DbUser } from './users.ts';
import { audit } from './db.ts';

declare module 'fastify' {
  interface FastifyRequest { user: DbUser & { iat?: number } }
}
declare module '@fastify/jwt' {
  interface FastifyJWT { payload: { sub: number; v: number }; user: DbUser }
}

/** Verify the bearer token (or ?token= for EventSource) and load the active user. */
export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  try {
    const q = req.query as { token?: string } | undefined;
    if (!req.headers.authorization && q?.token) req.headers.authorization = `Bearer ${q.token}`;
    const payload = await req.jwtVerify<{ sub: number }>();
    const user = await findById(Number(payload.sub));
    if (!user || !user.activo) return reply.code(401).send({ error: 'Usuario inactivo o inexistente' });
    req.user = user;
  } catch {
    return reply.code(401).send({ error: 'Sesión inválida o expirada' });
  }
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (!isAdmin(req.user)) return reply.code(403).send({ error: 'Solo el administrador puede realizar esta acción' });
}

export function publicUser(u: DbUser) {
  const { ...soc } = toSocUser(u);
  return soc;
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/login', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    schema: { body: { type: 'object', required: ['username', 'password'], properties: { username: { type: 'string', maxLength: 100 }, password: { type: 'string', maxLength: 200 } } } },
  }, async (req, reply) => {
    const { username, password } = req.body as { username: string; password: string };
    const user = await findByUsername(username.trim());
    if (!user || !user.activo || !(await verifyPassword(password, user.password_hash))) {
      await audit(username, 'login_fallido');
      return reply.code(401).send({ error: 'Usuario o contraseña incorrectos' });
    }
    const token = await reply.jwtSign({ sub: user.id, v: 1 }, { expiresIn: '12h' });
    await audit(user.username, 'login');
    return { token, user: publicUser(user) };
  });

  app.get('/api/auth/me', { preHandler: authenticate }, async req => ({ user: publicUser(req.user) }));
}

import pg from 'pg';
import { config } from './config.ts';

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });

export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function audit(usuario: string | null, accion: string, detalle: unknown = {}) {
  await pool.query('INSERT INTO audit_log (usuario, accion, detalle) VALUES ($1, $2, $3)', [usuario, accion, JSON.stringify(detalle)]);
}

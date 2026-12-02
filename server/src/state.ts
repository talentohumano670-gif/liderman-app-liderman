import type pg from 'pg';
import { pool } from './db.ts';
import { publish } from './events.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

/** Keys that hold UI-only state and must never be stored server-side. */
export const TRANSIENT_KEY = /^(show|clock$|qrModal|horarioPendingFile|clienteFilterOpen|zonaFilterOpen|view$|.*Form$|.*Search$|.*Sel$|.*Input$|new[A-Z]|bulkQrSummary|activeClienteId|expandedClienteIds|bibliotecaOpenKey|biblioFiltro|monitorFiltro|monitorTab|dashboardSubview|tracking|selectedPersonId|mapMode|gaugeValue|unidadAgentesView|horarioActiveZona|horarioParseError|catImportError|puntoForms|deptoClienteSel|deptoUnidadSel)/;

/** Keys only an administrator may read (credentials-adjacent). */
export const ADMIN_ONLY_KEYS = new Set(['users']);

export class VersionConflict extends Error {
  constructor(public key: string, public current: number) { super(`version conflict on ${key}`); }
}

export async function getAll(): Promise<Record<string, { value: Json; version: number }>> {
  const { rows } = await pool.query('SELECT key, value, version FROM soc_state');
  return Object.fromEntries(rows.map(r => [r.key, { value: r.value, version: r.version }]));
}

export async function getKey(key: string, c: pg.PoolClient | pg.Pool = pool) {
  const { rows } = await c.query('SELECT value, version FROM soc_state WHERE key = $1', [key]);
  return rows[0] as { value: Json; version: number } | undefined;
}

/**
 * Replace a collection. When `expectedVersion` is given and does not match the stored version,
 * throws VersionConflict so the client can refetch and merge.
 */
export async function putKey(key: string, value: Json, expectedVersion?: number, c: pg.PoolClient | pg.Pool = pool) {
  const { rows } = await c.query(
    `INSERT INTO soc_state (key, value, version) VALUES ($1, $2, 1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, version = soc_state.version + 1, updated_at = now()
     WHERE $3::int IS NULL OR soc_state.version = $3::int
     RETURNING version`,
    [key, JSON.stringify(value), expectedVersion ?? null],
  );
  if (!rows.length) {
    const cur = await getKey(key, c);
    throw new VersionConflict(key, cur?.version ?? 0);
  }
  publish({ type: 'state', key, version: rows[0].version });
  return rows[0].version as number;
}

/** Read-modify-write of one collection under a row lock (used by mobile sync projections). */
export async function mutateKey(c: pg.PoolClient, key: string, fn: (value: Json) => Json) {
  await c.query(`INSERT INTO soc_state (key, value) VALUES ($1, '[]') ON CONFLICT DO NOTHING`, [key]);
  const { rows } = await c.query('SELECT value FROM soc_state WHERE key = $1 FOR UPDATE', [key]);
  const next = fn(rows[0].value);
  const res = await c.query('UPDATE soc_state SET value = $2, version = version + 1, updated_at = now() WHERE key = $1 RETURNING version', [key, JSON.stringify(next)]);
  return { key, version: res.rows[0].version as number };
}

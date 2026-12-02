import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import type pg from 'pg';
import { pool } from './db.ts';
import type { Json } from './state.ts';

export interface DbUser {
  id: number; username: string; password_hash: string; nombres: string; tipo: 'liderman' | 'cliente'; perfil: string;
  cedula: string | null; correo: string | null; telefono: string | null; foto: string | null; permisos: string[];
  activo: boolean; extra: Json; created_at: Date;
}

export const hashPassword = (p: string) => bcrypt.hash(p, 10);
export const verifyPassword = (p: string, h: string) => bcrypt.compare(p, h);
export const randomPassword = () => randomBytes(9).toString('base64url');

export const isAdmin = (u: { perfil: string; tipo: string }) => u.tipo === 'liderman' && u.perfil === 'Administrador';
export const isFieldRole = (u: { perfil: string }) => ['Agente', 'Supervisor', 'Líder Zonal', 'Coordinador'].includes(u.perfil);

const fmtDate = (d: Date) => d.toLocaleDateString('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Guayaquil' });

/** Shape used by the SOC "Róster Operativo" (state.users). Never includes the password hash. */
export function toSocUser(u: DbUser) {
  return {
    ...(u.extra || {}),
    id: u.id, tipo: u.tipo, nombres: u.nombres, username: u.username, perfil: u.perfil,
    cedula: u.cedula || '', correo: u.correo || '', telefono: u.telefono || '', foto: u.foto || '',
    permisos: u.permisos || [], activo: u.activo, fechaCreacion: fmtDate(u.created_at),
  };
}

export async function listUsers(c: pg.Pool | pg.PoolClient = pool) {
  const { rows } = await c.query<DbUser>('SELECT * FROM usuarios ORDER BY id');
  return rows.map(toSocUser);
}

export async function findByUsername(username: string) {
  const { rows } = await pool.query<DbUser>('SELECT * FROM usuarios WHERE lower(username) = lower($1)', [username]);
  return rows[0];
}

export async function findById(id: number) {
  const { rows } = await pool.query<DbUser>('SELECT * FROM usuarios WHERE id = $1', [id]);
  return rows[0];
}

const KNOWN = new Set(['id', 'tipo', 'nombres', 'username', 'perfil', 'cedula', 'correo', 'telefono', 'foto', 'permisos', 'activo',
  'fechaCreacion', 'password', 'telefonoLiderman', 'celularCliente', 'telefonoLidermanVerificado', 'celularClienteVerificado']);

/**
 * Apply the SOC's users list: upsert by username. A non-empty `password` is hashed and never stored in clear.
 * New users without a password get a random one, returned in `credentials` so the SOC can deliver it.
 */
export async function upsertUsersFromSoc(c: pg.PoolClient, list: Json[]) {
  const credentials: { username: string; password: string; telefono: string }[] = [];
  for (const raw of list) {
    if (!raw || !raw.username || !raw.nombres) continue;
    const username = String(raw.username).trim();
    const telefono = raw.telefonoLiderman || raw.celularCliente || raw.telefono || null;
    const extra = Object.fromEntries(Object.entries(raw).filter(([k]) => !KNOWN.has(k)));
    const existing = (await c.query<DbUser>('SELECT * FROM usuarios WHERE lower(username) = lower($1)', [username])).rows[0];
    let password: string | null = raw.password ? String(raw.password) : null;
    if (!existing && !password) password = randomPassword();
    const hash = password ? await hashPassword(password) : existing!.password_hash;
    const vals = [username, hash, raw.nombres, raw.tipo === 'cliente' ? 'cliente' : 'liderman', raw.perfil || 'Agente', raw.cedula || null,
      raw.correo || null, telefono, raw.foto || null, JSON.stringify(raw.permisos || []), raw.activo !== false, JSON.stringify(extra)];
    if (existing) {
      await c.query(`UPDATE usuarios SET username=$1, password_hash=$2, nombres=$3, tipo=$4, perfil=$5, cedula=$6, correo=$7, telefono=$8,
        foto=$9, permisos=$10, activo=$11, extra=$12, updated_at=now() WHERE id=$13`, [...vals, existing.id]);
    } else {
      await c.query(`INSERT INTO usuarios (username, password_hash, nombres, tipo, perfil, cedula, correo, telefono, foto, permisos, activo, extra)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, vals);
    }
    if (password && (raw.telefonoLidermanVerificado || raw.celularClienteVerificado || !existing)) {
      credentials.push({ username, password, telefono: telefono || '' });
    }
  }
  return credentials;
}

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pool, tx } from './db.ts';
import { config } from './config.ts';
import { hashPassword } from './users.ts';
import { putKey, TRANSIENT_KEY } from './state.ts';

const schema = readFileSync(fileURLToPath(new URL('./schema.sql', import.meta.url)), 'utf8');

/** Demo field staff, ids match the design's agentesIds / people ids (1..6). */
const DEMO_STAFF = [
  { id: 1, username: 'lcardenas', nombres: 'Cárdenas Izquierdo Luis Augusto', perfil: 'Agente' },
  { id: 2, username: 'abravo', nombres: 'Bravo Mendoza Ana Lucía', perfil: 'Supervisor', correo: 'ana.bravo@liderman.com.ec' },
  { id: 3, username: 'jsalas', nombres: 'Salas Rengifo Jorge', perfil: 'Líder Zonal' },
  { id: 4, username: 'wsantos', nombres: 'Santos Vera Wilmer', perfil: 'Agente' },
  { id: 5, username: 'crivas', nombres: 'Rivas Torres Carlos', perfil: 'Agente' },
  { id: 6, username: 'mparedes', nombres: 'Paredes Loor Marcelo', perfil: 'Supervisor' },
];

export async function migrate() {
  await pool.query(schema);
  // Administrator account (only created once).
  const { rowCount } = await pool.query('SELECT 1 FROM usuarios WHERE perfil = $1 AND tipo = $2', ['Administrador', 'liderman']);
  if (!rowCount) {
    if (!config.adminPassword) throw new Error('ADMIN_PASSWORD es obligatorio para crear el administrador inicial');
    if (config.seedDemo) await seedDemo();
    await pool.query(
      `INSERT INTO usuarios (username, password_hash, nombres, tipo, perfil, permisos) VALUES ($1, $2, $3, 'liderman', 'Administrador', $4)`,
      [config.adminUser, await hashPassword(config.adminPassword), 'Flores Murillo Harry', JSON.stringify(['*'])],
    );
  }
}

async function seedDemo() {
  // Imported lazily: the seed is the design's demo data, shared with the frontend.
  const { initialState } = await import('../../soc-dashboard/src/store/seed.ts');
  const pass = await hashPassword(config.demoPassword);
  await tx(async c => {
    for (const p of DEMO_STAFF) {
      await c.query(`INSERT INTO usuarios (id, username, password_hash, nombres, tipo, perfil, correo, permisos) VALUES ($1,$2,$3,$4,'liderman',$5,$6,'[]') ON CONFLICT DO NOTHING`,
        [p.id, p.username, pass, p.nombres, p.perfil, p.correo || null]);
    }
    await c.query(`INSERT INTO usuarios (username, password_hash, nombres, tipo, perfil, correo, permisos) VALUES ('mparedes.cisco',$1,'Marcelo Paredes Loor','cliente','Jefe','m.paredes@cisco.com',$2) ON CONFLICT DO NOTHING`,
      [pass, JSON.stringify(['Dashboard Bitácoras', 'Reportería'])]);
    await c.query(`SELECT setval(pg_get_serial_sequence('usuarios','id'), (SELECT max(id) FROM usuarios))`);
    for (const [key, value] of Object.entries(initialState)) {
      if (TRANSIENT_KEY.test(key) || key === 'users' || typeof value !== 'object' || value === null) continue;
      await putKey(key, value, undefined, c);
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  migrate().then(() => { console.log('Migración completa'); return pool.end(); }).catch(e => { console.error(e); process.exit(1); });
}

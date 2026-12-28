/**
 * Carga inicial desde docs/Plantilla-Carga-Inicial.xlsx.
 *   npm run import -- archivo.xlsx            valida y carga
 *   npm run import -- archivo.xlsx --dry-run  solo valida (no escribe)
 * Une por nombre (cliente, unidad, punto), usuario y cédula, así que se puede volver a ejecutar sin duplicar.
 * Las contraseñas de los usuarios nuevos se generan aquí y se escriben en credenciales-<fecha>.csv.
 */
import ExcelJS from 'exceljs';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';
import { pool, tx, audit } from './db.ts';
import { migrate } from './migrate.ts';
import { getKey, putKey } from './state.ts';
import type { Json } from './state.ts';
import { upsertUsersFromSoc, randomPassword } from './users.ts';

type Row = Record<string, unknown>;
const PERFILES_LIDERMAN = ['Agente', 'Supervisor', 'Líder Zonal', 'Coordinador', 'Administrador'];
const PERFILES_CLIENTE = ['Gerente', 'Jefe', 'Operador', 'Supervisor'];

const s = (v: unknown) => String(v ?? '').trim();
const key = (v: unknown) => s(v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Column value by header, ignoring the trailing "*" and parenthesised hints. */
const col = (r: Row, name: string) => {
  const k = Object.keys(r).find(h => key(h.replace(/\*|\(.*\)/g, '')) === key(name));
  return k ? r[k] : '';
};
const cedula = (v: unknown) => { const d = s(v).replace(/\D/g, ''); return d.length === 9 ? `0${d}` : d; };

export interface ImportResult { errores: string[]; resumen: Record<string, number>; credenciales: { usuario: string; clave: string; nombres: string; perfil: string; celular: string }[] }

const cellValue = (v: unknown): unknown => {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    const o = v as { text?: unknown; result?: unknown; richText?: { text: string }[] };
    if (o.richText) return o.richText.map(r => r.text).join('');
    if (o.result != null) return o.result;
    if (o.text != null) return o.text;
    return '';
  }
  return v;
};

export async function readWorkbook(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const sheet = (n: string): Row[] => {
    const ws = wb.worksheets.find(x => key(x.name) === key(n));
    if (!ws) return [];
    const headers = (ws.getRow(1).values as unknown[]).slice(1).map(h => s(cellValue(h)));
    const out: Row[] = [];
    for (let r = 2; r <= ws.rowCount; r++) {
      const vals = ws.getRow(r).values as unknown[];
      const row: Row = Object.fromEntries(headers.map((h, i) => [h, cellValue(vals[i + 1])]));
      if (Object.values(row).some(v => s(v))) out.push(row);
    }
    return out;
  };
  return {
    clientes: sheet('Clientes'), unidades: sheet('Unidades'), puntos: sheet('Puntos de ronda'),
    liderman: sheet('Usuarios Liderman'), cliente: sheet('Usuarios Cliente'), colaboradores: sheet('Colaboradores'),
  };
}

/** Validate everything first; nothing is written if there is any error. */
export function validate(d: Awaited<ReturnType<typeof readWorkbook>>) {
  const err: string[] = [];
  const coord = (hoja: string, fila: number, lat: unknown, lng: unknown) => {
    const la = Number(lat), lo = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(lo) || s(lat) === '' || s(lng) === '') err.push(`${hoja} fila ${fila}: latitud/longitud obligatorias y numéricas`);
    else if (la < -5.1 || la > 2 || lo < -92.1 || lo > -75) err.push(`${hoja} fila ${fila}: coordenadas fuera de Ecuador (${la}, ${lo})`);
  };
  const clientes = new Set(d.clientes.map(r => key(col(r, 'Cliente'))));
  const unidades = new Set(d.unidades.map(r => `${key(col(r, 'Cliente'))}|${key(col(r, 'Unidad'))}`));
  const usernames = new Set<string>();
  d.clientes.forEach((r, i) => { if (!s(col(r, 'Cliente'))) err.push(`Clientes fila ${i + 2}: falta el nombre`); coord('Clientes', i + 2, col(r, 'Latitud'), col(r, 'Longitud')); });
  d.unidades.forEach((r, i) => {
    const f = i + 2;
    if (!clientes.has(key(col(r, 'Cliente')))) err.push(`Unidades fila ${f}: el cliente "${s(col(r, 'Cliente'))}" no está en la hoja Clientes`);
    if (!s(col(r, 'Unidad'))) err.push(`Unidades fila ${f}: falta el nombre de la unidad`);
    if (!s(col(r, 'Zona'))) err.push(`Unidades fila ${f}: falta la zona`);
    const imei = s(col(r, 'IMEI celular')).replace(/\D/g, '');
    if (imei && imei.length !== 15) err.push(`Unidades fila ${f}: el IMEI debe tener 15 dígitos`);
    coord('Unidades', f, col(r, 'Latitud'), col(r, 'Longitud'));
  });
  d.puntos.forEach((r, i) => {
    const f = i + 2;
    if (!unidades.has(`${key(col(r, 'Cliente'))}|${key(col(r, 'Unidad'))}`)) err.push(`Puntos de ronda fila ${f}: la unidad no está en la hoja Unidades`);
    if (!s(col(r, 'Punto'))) err.push(`Puntos de ronda fila ${f}: falta el nombre del punto`);
    const tipo = s(col(r, 'Tipo')) || 'Obligatorio';
    if (!['Obligatorio', 'Aleatorio'].includes(tipo)) err.push(`Puntos de ronda fila ${f}: Tipo debe ser Obligatorio o Aleatorio`);
    const h = s(col(r, 'Horario'));
    if (tipo === 'Obligatorio' && !/^\d{1,2}:\d{2}$/.test(h)) err.push(`Puntos de ronda fila ${f}: un punto Obligatorio necesita Horario HH:MM`);
    coord('Puntos de ronda', f, col(r, 'Latitud'), col(r, 'Longitud'));
  });
  const userCheck = (hoja: string, f: number, u: string) => {
    if (!/^[a-z0-9._-]{3,40}$/i.test(u)) err.push(`${hoja} fila ${f}: usuario inválido "${u}" (letras, números, punto o guion, sin espacios)`);
    else if (usernames.has(u.toLowerCase())) err.push(`${hoja} fila ${f}: usuario "${u}" repetido`);
    usernames.add(u.toLowerCase());
  };
  d.liderman.forEach((r, i) => {
    const f = i + 2;
    if (!s(col(r, 'Nombres completos'))) err.push(`Usuarios Liderman fila ${f}: faltan los nombres`);
    if (cedula(col(r, 'Cédula')).length !== 10) err.push(`Usuarios Liderman fila ${f}: la cédula debe tener 10 dígitos`);
    if (!PERFILES_LIDERMAN.includes(s(col(r, 'Perfil')))) err.push(`Usuarios Liderman fila ${f}: perfil inválido (${PERFILES_LIDERMAN.join(', ')})`);
    userCheck('Usuarios Liderman', f, s(col(r, 'Usuario')));
    const c = s(col(r, 'Cliente asignado')), u = s(col(r, 'Unidad asignada'));
    if ((c || u) && !unidades.has(`${key(c)}|${key(u)}`)) err.push(`Usuarios Liderman fila ${f}: la unidad asignada no está en la hoja Unidades`);
  });
  d.cliente.forEach((r, i) => {
    const f = i + 2;
    if (!s(col(r, 'Nombres completos'))) err.push(`Usuarios Cliente fila ${f}: faltan los nombres`);
    if (!PERFILES_CLIENTE.includes(s(col(r, 'Perfil')))) err.push(`Usuarios Cliente fila ${f}: perfil inválido (${PERFILES_CLIENTE.join(', ')})`);
    if (!clientes.has(key(col(r, 'Cliente')))) err.push(`Usuarios Cliente fila ${f}: el cliente no está en la hoja Clientes`);
    userCheck('Usuarios Cliente', f, s(col(r, 'Usuario')));
  });
  d.colaboradores.forEach((r, i) => {
    const f = i + 2;
    if (!unidades.has(`${key(col(r, 'Cliente'))}|${key(col(r, 'Unidad'))}`)) err.push(`Colaboradores fila ${f}: la unidad no está en la hoja Unidades`);
    if (!s(col(r, 'Nombres completos'))) err.push(`Colaboradores fila ${f}: faltan los nombres`);
    if (cedula(col(r, 'Cédula')).length !== 10) err.push(`Colaboradores fila ${f}: la cédula debe tener 10 dígitos`);
  });
  // Líder zonal referenced by Unidades must be a Líder Zonal/Supervisor/Coordinador user in the file.
  const leaders = new Map(d.liderman.filter(r => ['Líder Zonal', 'Supervisor', 'Coordinador'].includes(s(col(r, 'Perfil')))).map(r => [s(col(r, 'Usuario')).toLowerCase(), s(col(r, 'Nombres completos'))]));
  d.unidades.forEach((r, i) => {
    const lz = s(col(r, 'Líder Zonal')).toLowerCase();
    if (!lz) err.push(`Unidades fila ${i + 2}: falta el usuario del Líder Zonal`);
    else if (!leaders.has(lz)) err.push(`Unidades fila ${i + 2}: "${lz}" no es Líder Zonal/Supervisor/Coordinador en la hoja Usuarios Liderman`);
  });
  return { errores: err, leaders };
}

const nextId = (list: { id?: number }[]) => list.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;

export async function importData(d: Awaited<ReturnType<typeof readWorkbook>>, c: pg.PoolClient, leaders: Map<string, string>): Promise<Omit<ImportResult, 'errores'>> {
  // 1. Users (new ones get a generated password).
  const existing = new Set((await c.query('SELECT lower(username) u FROM usuarios')).rows.map(r => r.u));
  const credenciales: ImportResult['credenciales'] = [];
  const users = [
    ...d.liderman.map(r => ({ tipo: 'liderman', nombres: s(col(r, 'Nombres completos')), cedula: cedula(col(r, 'Cédula')), username: s(col(r, 'Usuario')).toLowerCase(), perfil: s(col(r, 'Perfil')), telefono: s(col(r, 'Celular')), correo: s(col(r, 'Correo')) })),
    ...d.cliente.map(r => ({ tipo: 'cliente', nombres: s(col(r, 'Nombres completos')), username: s(col(r, 'Usuario')).toLowerCase(), perfil: s(col(r, 'Perfil')), telefono: s(col(r, 'Celular')), correo: s(col(r, 'Correo')), cliente: s(col(r, 'Cliente')), permisos: s(col(r, 'Módulos visibles')).split(',').map(x => x.trim()).filter(Boolean) })),
  ].map(u => {
    if (existing.has(u.username)) return u;
    const clave = randomPassword();
    credenciales.push({ usuario: u.username, clave, nombres: u.nombres, perfil: u.perfil, celular: u.telefono });
    return { ...u, password: clave };
  });
  await upsertUsersFromSoc(c, users);
  const ids = new Map((await c.query('SELECT id, lower(username) u FROM usuarios')).rows.map(r => [r.u, r.id as number]));

  // 2. Clients, units, round points (merged by name).
  const clientes: Json[] = structuredClone((await getKey('clientes', c))?.value || []);
  const allUnits = () => clientes.flatMap(cl => cl.unidades || []);
  const allPoints = () => allUnits().flatMap((u: Json) => u.puntosRonda || []);
  const findCliente = (n: unknown) => clientes.find(cl => key(cl.nombre) === key(n));
  for (const r of d.clientes) {
    let cl = findCliente(col(r, 'Cliente'));
    if (!cl) { cl = { id: nextId(clientes), nombre: s(col(r, 'Cliente')), unidades: [] }; clientes.push(cl); }
    Object.assign(cl, { lat: String(col(r, 'Latitud')), lng: String(col(r, 'Longitud')), ruc: s(col(r, 'RUC')), contacto: s(col(r, 'Contacto')), telefono: s(col(r, 'Teléfono')), correo: s(col(r, 'Correo')) });
  }
  const findUnidad = (cn: unknown, un: unknown) => findCliente(cn)?.unidades?.find((u: Json) => key(u.nominativo) === key(un));
  for (const r of d.unidades) {
    const cl = findCliente(col(r, 'Cliente'));
    let u = findUnidad(col(r, 'Cliente'), col(r, 'Unidad'));
    if (!u) { u = { id: nextId(allUnits()), nominativo: s(col(r, 'Unidad')), agentesIds: [], puntosRonda: [] }; (cl.unidades ||= []).push(u); }
    Object.assign(u, { lat: String(col(r, 'Latitud')), lng: String(col(r, 'Longitud')), zona: s(col(r, 'Zona')), responsable: leaders.get(s(col(r, 'Líder Zonal')).toLowerCase()) || '', imei: s(col(r, 'IMEI celular')).replace(/\D/g, '') });
  }
  for (const r of d.puntos) {
    const u = findUnidad(col(r, 'Cliente'), col(r, 'Unidad'));
    u.puntosRonda ||= [];
    let p = u.puntosRonda.find((x: Json) => key(x.nombre) === key(col(r, 'Punto')));
    if (!p) { p = { id: nextId(allPoints()), nombre: s(col(r, 'Punto')) }; u.puntosRonda.push(p); }
    const horario = s(col(r, 'Horario'));
    Object.assign(p, { lat: String(col(r, 'Latitud')), lng: String(col(r, 'Longitud')), horario, hora: horario, tipo: s(col(r, 'Tipo')) || 'Obligatorio', veces: Math.max(1, Number(col(r, 'Veces por turno')) || 1) });
  }
  // Zones (Zonas y Responsables): each unit's zone exists with its Líder Zonal; clients inherit their first unit's zone.
  const REGION: Record<string, string> = { 1: 'Guayaquil', 2: 'Guayaquil', 3: 'Guayaquil', 4: 'Guayaquil', 5: 'Guayaquil', 17: 'Guayaquil', 7: 'Quito', 8: 'Quito', 9: 'Quito', 13: 'Cuenca', 10: 'Oriente', 11: 'Oriente', 12: 'Oriente', 15: 'Oriente', 16: 'Oriente' };
  const zonas: Json[] = structuredClone((await getKey('zonas', c))?.value || []);
  for (const r of d.unidades) {
    const nombre = s(col(r, 'Zona'));
    const responsable = leaders.get(s(col(r, 'Líder Zonal')).toLowerCase()) || '';
    let z = zonas.find(x => key(x.nombre) === key(nombre));
    if (!z) { z = { id: nextId(zonas), nombre, region: REGION[nombre.replace(/\D/g, '')] || 'Otra', responsable: '', telefono: '', correo: '' }; zonas.push(z); }
    if (responsable) z.responsable = responsable;
    const cl = findCliente(col(r, 'Cliente'));
    if (cl && !cl.zona) { cl.zona = nombre; cl.responsable = z.responsable; }
  }
  await putKey('zonas', zonas, undefined, c);

  // 3. Agent assignment: each assigned user ends up in exactly one unit.
  for (const r of d.liderman) {
    const u = findUnidad(col(r, 'Cliente asignado'), col(r, 'Unidad asignada'));
    const id = ids.get(s(col(r, 'Usuario')).toLowerCase());
    if (!u || !id) continue;
    for (const x of allUnits()) x.agentesIds = (x.agentesIds || []).filter((a: number) => a !== id);
    u.agentesIds.push(id);
  }
  await putKey('clientes', clientes, undefined, c);

  // 4. Client staff (merged by cédula).
  const colab: Json[] = structuredClone((await getKey('colaboradores', c))?.value || []);
  for (const r of d.colaboradores) {
    const cl = findCliente(col(r, 'Cliente')); const u = findUnidad(col(r, 'Cliente'), col(r, 'Unidad'));
    const ced = cedula(col(r, 'Cédula'));
    let x = colab.find(k => k.cedula === ced);
    if (!x) { x = { id: nextId(colab), cedula: ced, fechaInicio: '', fechaFin: '' }; colab.push(x); }
    Object.assign(x, { clienteId: cl.id, unidadId: u.id, nombres: s(col(r, 'Nombres completos')), celular: s(col(r, 'Celular')), area: s(col(r, 'Área')), cargo: s(col(r, 'Cargo')), jefe: s(col(r, 'Jefe inmediato')), estado: s(col(r, 'Estado')) || 'Activo' });
  }
  await putKey('colaboradores', colab, undefined, c);
  return {
    credenciales,
    resumen: { clientes: d.clientes.length, unidades: d.unidades.length, puntos: d.puntos.length, usuarios: users.length, usuariosNuevos: credenciales.length, colaboradores: d.colaboradores.length },
  };
}

async function main() {
  const file = process.argv[2];
  const dry = process.argv.includes('--dry-run');
  if (!file) { console.error('Uso: npm run import -- archivo.xlsx [--dry-run]'); process.exit(2); }
  const d = await readWorkbook(readFileSync(file));
  const { errores, leaders } = validate(d);
  if (errores.length) { console.error(`Se encontraron ${errores.length} errores; no se cargó nada:\n- ${errores.join('\n- ')}`); process.exit(1); }
  if (dry) { console.log('Validación OK (dry-run, no se escribió nada).'); return; }
  await migrate();
  const r = await tx(c => importData(d, c, leaders));
  await audit('importador', 'carga_inicial', r.resumen);
  console.log('Carga completa:', r.resumen);
  if (r.credenciales.length) {
    const out = `credenciales-${new Date().toISOString().slice(0, 10)}.csv`;
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    writeFileSync(out, '﻿Usuario,Clave,Nombres,Perfil,Celular\n' + r.credenciales.map(x => [x.usuario, x.clave, x.nombres, x.perfil, x.celular].map(esc).join(',')).join('\n'), { mode: 0o600 });
    console.log(`Credenciales de ${r.credenciales.length} usuarios nuevos en ${out} — entréguelas y luego borre el archivo.`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then(() => pool.end()).catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}

import type { QrSpec } from '../components/QrModal';
import { C } from '../lib/theme';
import { initialsOf } from '../lib/avatar';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Cliente = any;
export type Unidad = any;
export type PuntoRonda = any;

/** Next id across every punto de ronda of every unidad (ids are global in the prototype). */
export function nextPuntoId(clientes: Cliente[]): number {
  let max = 0;
  for (const c of clientes) for (const u of c.unidades || []) for (const p of u.puntosRonda || []) max = Math.max(max, Number(p.id) || 0);
  return max + 1;
}

/** Immutable update of one unidad inside the clientes tree. */
export function mapUnidad(clientes: Cliente[], clienteId: number, unidadId: number, fn: (u: Unidad) => Unidad): Cliente[] {
  return clientes.map(c => c.id !== clienteId ? c : { ...c, unidades: c.unidades.map((u: Unidad) => u.id !== unidadId ? u : fn(u)) });
}

export const zonalQr = (c: Cliente): QrSpec => ({
  title: 'QR Zonal', subtitle: c.nombre, code: `ZN-${c.id}`, tipoLabel: 'ronda zonal (supervisor)',
  data: `ZONAL:${c.id}:${c.nombre}`, clienteNombre: c.nombre, unidadNombre: '', zona: '', scanLabel: 'Escanee su supervisión',
});

export const rondaQr = (u: Unidad, c: Cliente): QrSpec => ({
  title: 'QR Ronda Agente', subtitle: `${u.nominativo} — ${c.nombre}`, code: `UN-${u.id}`, tipoLabel: 'ronda de agente',
  data: `UNIDAD:${u.id}:${u.nominativo}:${u.lat},${u.lng}`, clienteNombre: c.nombre, unidadNombre: u.nominativo, zona: u.zona, scanLabel: 'Escanee su supervisión',
});

export const puntoQr = (p: PuntoRonda, u: Unidad, c: Cliente): QrSpec => {
  const hora = p.hora || p.horario || '';
  return {
    title: 'QR Punto de Ronda', subtitle: `${p.nombre} · ${u.nominativo} — ${c.nombre}`, code: `PT-${p.id}`,
    tipoLabel: `marcación programada ${hora} · ${p.lat}, ${p.lng}`,
    data: `PUNTO|${p.id}|${p.nombre}|${p.lat}|${p.lng}|${hora}|UN-${u.id}`,
    clienteNombre: c.nombre, unidadNombre: `${u.nominativo} · ${p.nombre}`, zona: u.zona, scanLabel: 'Escanee su marcación de ronda',
  };
};

/** Client logo (uploaded data URL) or an initials placeholder circle. */
export function ClienteLogo({ cliente, size }: { cliente: Cliente; size: number }) {
  if (cliente.logo) return <img src={cliente.logo} alt={cliente.nombre} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', background: '#fff', border: `1px solid ${C.border}` }} />;
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', background: `linear-gradient(135deg,${C.primary},${C.border})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: Math.round(size * 0.34), color: '#fff', border: `1px solid ${C.border}` }}>
      {initialsOf(cliente.nombre || '?')}
    </div>
  );
}

/** Modal field input style (prototype: full width, margin 4px 0 12px). */
export const fieldInput = (bg: string = C.bg) => ({ width: '100%', margin: '4px 0 12px', padding: '8px 10px', background: bg, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 12, boxSizing: 'border-box' as const });

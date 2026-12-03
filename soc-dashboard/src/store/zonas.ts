import { useMemo } from 'react';
import { useApp } from './AppStore';
import { usePeople } from './people';
import { zonaRegions } from '../lib/constants';

export interface Zona {
  id: number; nombre: string; region: string;
  /** Supervisor responsible for the zone (user with perfil Supervisor in Róster Operativo). */
  responsable: string; responsableUsername?: string;
  /** Responsible's field data. */
  celular?: string; imei?: string; placa?: string;
  /** @deprecated kept for zones saved before the celular field */ telefono?: string; correo?: string;
}
export interface Supervisor { nombres: string; username?: string; celular?: string }
export const REGIONES = ['Guayaquil', 'Quito', 'Cuenca', 'Oriente', 'Costa', 'Sierra', 'Otra'];

/** Zonas defined in "Zonas y Responsables" (falls back to the official list when none were saved yet). */
export function useZonas() {
  const { state } = useApp();
  const { people } = usePeople();
  return useMemo(() => {
    const saved: Zona[] | undefined = state.zonas;
    const zonas: Zona[] = saved && saved.length ? saved : zonaRegions.flatMap((g, gi) => g.zonas.map((z, i) => ({ id: gi * 100 + i + 1, nombre: z, region: g.label, responsable: '' })));
    // Zone responsible: a user created with the Supervisor profile in Róster Operativo.
    const sup: Supervisor[] = [];
    for (const u of (state.users || []) as { tipo?: string; perfil?: string; nombres?: string; username?: string; telefono?: string; telefonoLiderman?: string; activo?: boolean }[]) {
      if (u.tipo !== 'cliente' && u.activo !== false && u.perfil === 'Supervisor' && u.nombres) sup.push({ nombres: u.nombres, username: u.username, celular: u.telefono || u.telefonoLiderman || '' });
    }
    // Demo without server: the design's supervisors.
    if (!state.serverMode) for (const p of people) if (p.role === 'supervisores' && !sup.some(x => x.nombres === p.name || p.name.split(' ').every(w => x.nombres.includes(w)))) sup.push({ nombres: p.name });
    const supervisores = sup.sort((a, b) => a.nombres.localeCompare(b.nombres, 'es'));
    const responsables = supervisores.map(x => x.nombres);
    const byName = (n?: string) => zonas.find(z => z.nombre === n);
    return { zonas, responsables, supervisores, byName };
  }, [state.zonas, state.users, state.serverMode, people]);
}

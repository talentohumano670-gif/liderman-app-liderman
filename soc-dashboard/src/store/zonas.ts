import { useMemo } from 'react';
import { useApp } from './AppStore';
import { usePeople } from './people';
import { zonaRegions } from '../lib/constants';

export interface Zona { id: number; nombre: string; region: string; responsable: string; telefono?: string; correo?: string }
export const REGIONES = ['Guayaquil', 'Quito', 'Cuenca', 'Oriente', 'Costa', 'Sierra', 'Otra'];

/** Zonas defined in "Zonas y Responsables" (falls back to the official list when none were saved yet). */
export function useZonas() {
  const { state } = useApp();
  const { people } = usePeople();
  return useMemo(() => {
    const saved: Zona[] | undefined = state.zonas;
    const zonas: Zona[] = saved && saved.length ? saved : zonaRegions.flatMap((g, gi) => g.zonas.map((z, i) => ({ id: gi * 100 + i + 1, nombre: z, region: g.label, responsable: '' })));
    // Who can be a zone responsible: Líder Zonal / Supervisor / Coordinador from Róster Operativo (+ demo supervisors).
    const names = new Set<string>();
    if (state.serverMode) for (const u of (state.users || []) as { tipo?: string; perfil?: string; nombres?: string; activo?: boolean }[]) {
      if (u.tipo !== 'cliente' && u.activo !== false && ['Líder Zonal', 'Supervisor', 'Coordinador'].includes(u.perfil || '') && u.nombres) names.add(u.nombres);
    }
    else for (const p of people) if (p.role === 'supervisores') names.add(p.name); // demo staff
    const responsables = [...names].sort((a, b) => a.localeCompare(b, 'es'));
    const byName = (n?: string) => zonas.find(z => z.nombre === n);
    return { zonas, responsables, byName };
  }, [state.zonas, state.users, state.serverMode, people]);
}

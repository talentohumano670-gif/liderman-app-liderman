import { useMemo } from 'react';
import { useApp } from './AppStore';
import { people as demoPeople, trails as demoTrails } from '../lib/constants';
import type { Person } from '../lib/constants';

export interface GeoPoint { lat: number; lng: number; at?: string }
export interface FieldPerson extends Person {
  perfil: string;
  foto?: string;
  /** App session state: active from login until logout in the mobile app. */
  activo: boolean;
  desde?: string;
  lastSeen?: string;
}

interface LiveRow { id: number; nombres: string; perfil: string; foto?: string; activo: boolean | null; desde?: string; last_seen?: string; trail: GeoPoint[] }

/** Demo: the design's map-percentage trails placed over Guayaquil (Kennedy / Urdesa area). */
const demoGeo = (pts: [number, number][]): GeoPoint[] => pts.map(([top, left], i) => ({ lat: -2.155 - top * 0.00035, lng: -79.915 + left * 0.00045, at: new Date(Date.now() - (pts.length - 1 - i) * 12 * 60000).toISOString() }));

/**
 * Field staff for Radar Operativo / Socios Estratégicos / Ecosistema Móvil.
 * Connected to the server: Róster Operativo users + app session (presence) + GPS trail of the last 24 h.
 * Without a server (demo): the design's fixed people and trails.
 */
export function usePeople(): { people: FieldPerson[]; geo: Record<number, GeoPoint[]> } {
  const { state } = useApp();
  return useMemo(() => {
    const live: LiveRow[] | undefined = state.gpsLive;
    if (!state.serverMode || !live) {
      return {
        people: demoPeople.map(p => ({ ...p, perfil: p.role === 'agentes' ? 'Agente' : 'Supervisor', activo: p.status !== 'offline' })),
        geo: Object.fromEntries(Object.entries(demoTrails).map(([id, t]) => [Number(id), demoGeo(t)])),
      };
    }
    const now = Date.now();
    const people: FieldPerson[] = live.map(r => {
      const last = r.trail.at(-1)?.at || r.last_seen;
      const age = last ? now - Date.parse(last) : Infinity;
      const activo = !!r.activo;
      return {
        id: r.id, name: r.nombres, perfil: r.perfil, foto: r.foto || undefined,
        role: r.perfil === 'Agente' ? 'agentes' : 'supervisores',
        activo, desde: r.desde, lastSeen: last,
        status: !activo ? 'offline' : age < 10 * 60000 ? 'online' : 'idle',
      };
    });
    return { people, geo: Object.fromEntries(live.filter(r => r.trail.length).map(r => [r.id, r.trail])) };
  }, [state.serverMode, state.gpsLive]);
}

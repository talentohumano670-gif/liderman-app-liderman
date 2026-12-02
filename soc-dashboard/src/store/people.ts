import { useMemo } from 'react';
import { useApp } from './AppStore';
import { people as demoPeople, trails as demoTrails } from '../lib/constants';
import type { Person } from '../lib/constants';

interface LiveRow { id: number; nombres: string; perfil: string; foto?: string; trail: { lat: number; lng: number; at: string }[] }

/**
 * Field staff for Radar Operativo / Socios Estratégicos / Ecosistema Móvil.
 * Connected to the server: built from Róster Operativo users + live GPS (state.gpsLive).
 * Without a server (demo): the design's fixed people and trails.
 */
export function usePeople(): { people: Person[]; trails: Record<number, [number, number][]> } {
  const { state } = useApp();
  return useMemo(() => {
    const live: LiveRow[] | undefined = state.gpsLive;
    if (!state.serverMode || !live) return { people: demoPeople, trails: demoTrails };
    const now = Date.now();
    const pts = live.flatMap(r => r.trail);
    const lats = pts.map(p => p.lat), lngs = pts.map(p => p.lng);
    const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
    const spanLat = Math.max(maxLat - minLat, 0.002), spanLng = Math.max(maxLng - minLng, 0.002);
    // Project lat/lng into the map box as [top%, left%] with a 10% margin.
    const proj = (p: { lat: number; lng: number }): [number, number] => [10 + 80 * (maxLat - p.lat) / spanLat, 10 + 80 * (p.lng - minLng) / spanLng];
    const people: Person[] = live.map(r => {
      const last = r.trail.at(-1);
      const age = last ? now - Date.parse(last.at) : Infinity;
      return { id: r.id, name: r.nombres, role: r.perfil === 'Agente' ? 'agentes' : 'supervisores', status: age < 5 * 60000 ? 'online' : age < 30 * 60000 ? 'idle' : 'offline' };
    });
    const trails = Object.fromEntries(live.filter(r => r.trail.length).map(r => [r.id, r.trail.map(proj)]));
    return { people, trails };
  }, [state.serverMode, state.gpsLive]);
}

import { useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useApp } from '../store/AppStore';
import { usePeople } from '../store/people';
import type { FieldPerson, GeoPoint } from '../store/people';
import { avatarUrl } from '../lib/avatar';
import { C } from '../lib/theme';
import { card, input } from '../components/ui';

const statusColors: Record<string, string> = { online: C.success, idle: C.warning, offline: '#6b7690' };

/** Street map (OpenStreetMap) and satellite (Esri World Imagery): free tile services, no API key. */
const LAYERS = {
  mapa: () => L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }),
  satelite: () => L.layerGroup([
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imágenes © Esri' }),
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, opacity: 0.8 }),
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 }),
  ]),
};
const GYE: L.LatLngTuple = [-2.17, -79.9];

const hhmm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Guayaquil' }) : '');
const ago = (iso?: string) => {
  if (!iso) return 'sin señal';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'hace segundos' : m < 60 ? `hace ${m} min` : `hace ${Math.floor(m / 60)} h`;
};
/** Active in the app but no GPS report for more than 30 minutes (or never). */
const STALE_MS = 30 * 60000;
const lastReport = (p: FieldPerson, t?: GeoPoint[]) => t?.at(-1)?.at || p.lastSeen;
export const sinUbicacion = (p: FieldPerson, t?: GeoPoint[]) => {
  if (!p.activo) return false;
  const last = lastReport(p, t);
  return !last || Date.now() - Date.parse(last) > STALE_MS;
};
const STALE_BADGE = `<span style="margin-top:2px;padding:1px 5px;border-radius:5px;background:#f1556c;color:#fff;font:700 9px sans-serif;white-space:nowrap;">Sin ubicación &gt; 30 min</span>`;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Face marker: the person's photo (or initials) in a ring colored by app-session status. */
function faceIcon(p: FieldPerson, selected: boolean, stale = false) {
  const color = statusColors[p.status];
  const size = selected ? 52 : 42;
  const src = p.foto || avatarUrl(p.name, p.role === 'agentes' ? '6A5AE0' : '16c98d');
  const first = p.name.split(/\s+/).slice(-2).join(' ');
  return L.divIcon({
    className: '',
    iconSize: [size, size + (stale ? 34 : 18)],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="display:flex;flex-direction:column;align-items:center;filter:${p.activo ? 'none' : 'grayscale(1)'};">
      <div style="position:relative;width:${size}px;height:${size}px;">
        ${p.status === 'online' ? `<span style="position:absolute;inset:-6px;border-radius:50%;background:${color}55;animation:pulseDot 1.6s infinite;"></span>` : ''}
        <img src="${esc(src)}" style="position:relative;width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;border:3px solid ${stale ? '#f1556c' : color};box-shadow:0 2px 8px rgba(0,0,0,.45);background:#22304a;" />
      </div>
      <span style="margin-top:3px;padding:1px 6px;border-radius:6px;background:#0e1526e6;color:#fff;font:600 10px sans-serif;white-space:nowrap;">${esc(first)}</span>
      ${stale ? STALE_BADGE : ''}
    </div>`,
  });
}

/** Radar Operativo: live map with faces of supervisors/agents and the route of the selected person. */
export default function Tracking() {
  const { state: s, setState } = useApp();
  const { people, geo } = usePeople();
  const role: string = s.trackingRole || 'supervisores';
  const search: string = s.trackingSearch || '';
  const mapMode: 'mapa' | 'satelite' = s.mapMode === 'satelite' ? 'satelite' : 'mapa';
  const selectedId: number | undefined = s.selectedPersonId;

  const rolePeople = useMemo(() => people.filter(p => p.role === role), [people, role]);
  const listed = rolePeople.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  const selected = people.find(p => p.id === selectedId);
  const activos = rolePeople.filter(p => p.activo).length;
  const stale = rolePeople.filter(p => sinUbicacion(p, geo[p.id])).length;

  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const base = useRef<L.Layer | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const route = useRef<L.LayerGroup | null>(null);
  const fittedFor = useRef<string>('');

  // Create the map once.
  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView(GYE, 13);
    markers.current = L.layerGroup().addTo(m);
    route.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; base.current = null; };
  }, []);

  // Street / satellite layer.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (base.current) m.removeLayer(base.current);
    base.current = LAYERS[mapMode]().addTo(m);
    (base.current as L.Layer & { bringToBack?: () => void }).bringToBack?.();
  }, [mapMode]);

  // Faces at each person's last position.
  useEffect(() => {
    const g = markers.current, m = map.current;
    if (!g || !m) return;
    g.clearLayers();
    const pts: L.LatLngTuple[] = [];
    for (const p of rolePeople) {
      const t = geo[p.id];
      if (!t?.length) continue;
      const last = t[t.length - 1];
      pts.push([last.lat, last.lng]);
      L.marker([last.lat, last.lng], { icon: faceIcon(p, p.id === selectedId, sinUbicacion(p, t)), zIndexOffset: p.id === selectedId ? 1000 : p.activo ? 500 : 0 })
        .on('click', () => setState({ selectedPersonId: p.id }))
        .bindTooltip(`${p.name} · ${p.activo ? 'Activo' : 'Sesión cerrada'}`, { direction: 'top', offset: [0, -24] })
        .addTo(g);
    }
    // Frame everyone the first time we have positions for this role.
    const key = `${role}:${pts.length > 0}`;
    if (pts.length && fittedFor.current !== key && !selectedId) {
      m.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 16 });
      fittedFor.current = key;
    }
  }, [rolePeople, geo, selectedId, role, setState]);

  // Route of the selected person.
  useEffect(() => {
    const g = route.current, m = map.current;
    if (!g || !m) return;
    g.clearLayers();
    const t: GeoPoint[] = selectedId ? geo[selectedId] || [] : [];
    if (!t.length) return;
    const line = t.map(p => [p.lat, p.lng] as L.LatLngTuple);
    L.polyline(line, { color: '#ffffff', weight: 8, opacity: 0.7 }).addTo(g);
    L.polyline(line, { color: C.primary, weight: 5, opacity: 0.95, dashArray: '10 6' }).addTo(g);
    L.circleMarker(line[0], { radius: 7, color: '#fff', weight: 2, fillColor: C.success, fillOpacity: 1 })
      .bindTooltip(`Inicio ${hhmm(t[0].at)}`.trim()).addTo(g);
    m.fitBounds(L.latLngBounds(line), { padding: [70, 70], maxZoom: 17 });
  }, [selectedId, geo]);

  const roleBtn = (r: string): CSSProperties => ({ padding: '7px 14px', borderRadius: 8, border: `1px solid ${role === r ? C.primary : C.border}`, background: role === r ? C.primary : C.bg, color: role === r ? '#fff' : C.soft, fontSize: 12, fontWeight: 600, cursor: 'pointer' });
  const modeBtn = (m: string): CSSProperties => ({ padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer', background: mapMode === m ? C.primary : 'transparent', color: mapMode === m ? '#fff' : C.soft });
  const selTrail = selectedId ? geo[selectedId] || [] : [];

  return (
    <div>
      <h4 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-map-pin-user-line" style={{ color: C.success }} />Tracking de usuarios</h4>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', ...card, padding: '12px 16px', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setState({ trackingRole: 'supervisores', selectedPersonId: undefined })} style={roleBtn('supervisores')}><i className="ri-shield-user-fill" style={{ marginRight: 5 }} />Supervisores</button>
          <button onClick={() => setState({ trackingRole: 'agentes', selectedPersonId: undefined })} style={roleBtn('agentes')}><i className="ri-user-location-fill" style={{ marginRight: 5 }} />Agentes</button>
        </div>
        <div style={{ fontSize: 12, color: C.soft, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <span><span style={{ color: C.success, fontWeight: 700 }}>{activos}</span> activos de {rolePeople.length}</span>
          {stale > 0 && <span role="status" style={{ padding: '2px 8px', borderRadius: 6, background: `${C.danger}26`, color: C.danger, fontWeight: 700 }}><i className="ri-signal-wifi-error-line" style={{ marginRight: 4 }} />{stale} sin ubicación &gt; 30 min</span>}
          <span>Seleccionado: <strong style={{ color: C.text }}>{selected?.name || '—'}</strong></span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: '2.6 1 420px', height: 560, position: 'relative', borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.border}` }}>
          <div ref={box} style={{ position: 'absolute', inset: 0, background: '#e5e3df' }} />
          <div style={{ position: 'absolute', top: 12, left: 56, background: '#0e1526cc', border: `1px solid ${C.border}`, borderRadius: 8, padding: 4, display: 'flex', gap: 4, zIndex: 500 }}>
            <span onClick={() => setState({ mapMode: 'mapa' })} style={modeBtn('mapa')}>Mapa</span>
            <span onClick={() => setState({ mapMode: 'satelite' })} style={modeBtn('satelite')}>Satélite</span>
          </div>
          <div style={{ position: 'absolute', top: 12, right: 12, background: '#0e1526cc', border: `1px solid ${C.border}`, borderRadius: 8, padding: '5px 10px', fontSize: 10.5, color: C.soft, display: 'flex', alignItems: 'center', gap: 6, zIndex: 500 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: C.success, animation: 'pulseDot 1.4s infinite' }} />GPS del celular · recorrido en vivo
          </div>
          {selected && (
            <div style={{ position: 'absolute', bottom: 24, left: 12, right: 12, maxWidth: 380, background: '#0e1526e6', border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 12px', zIndex: 500, display: 'flex', gap: 10, alignItems: 'center' }}>
              <img src={selected.foto || avatarUrl(selected.name)} alt="" style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', border: `2px solid ${statusColors[selected.status]}` }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selected.name}</div>
                <div style={{ fontSize: 10.5, color: C.soft }}>
                  {selected.perfil} · {selected.activo ? <span style={{ color: C.success }}>Activo{selected.desde ? ` desde ${hhmm(selected.desde)}` : ''}</span> : <span>Sesión cerrada{selected.desde ? ` a las ${hhmm(selected.desde)}` : ''}</span>}
                </div>
                <div style={{ fontSize: 10.5, color: C.soft }}>{selTrail.length ? `Recorrido: ${selTrail.length} puntos · desde ${hhmm(selTrail[0].at) || 'hoy'}` : 'Sin recorrido registrado hoy'}</div>
              </div>
              <i className="ri-close-line" onClick={() => setState({ selectedPersonId: undefined })} style={{ cursor: 'pointer', color: C.soft, fontSize: 18 }} />
            </div>
          )}
        </div>

        <div style={{ flex: '1 1 240px', height: 560, background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <input placeholder="Buscar nombre o alias..." value={search} onChange={e => setState({ trackingSearch: e.target.value })} style={{ ...input, margin: 12 }} />
          <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 8px' }}>
            {listed.map(p => (
              <div key={p.id} onClick={() => setState({ selectedPersonId: p.id })} style={{ padding: '9px 10px', borderRadius: 8, marginBottom: 4, cursor: 'pointer', background: selectedId === p.id ? C.hover : 'transparent', display: 'flex', gap: 10, alignItems: 'center' }}>
                <img src={p.foto || avatarUrl(p.name, p.role === 'agentes' ? '6A5AE0' : '16c98d')} alt="" style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover', border: `2px solid ${statusColors[p.status]}`, filter: p.activo ? 'none' : 'grayscale(1)', flexShrink: 0 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                  <div style={{ fontSize: 10.5, color: p.activo ? C.success : C.soft }}>
                    {p.activo ? 'Activo' : 'Sesión cerrada'} <span style={{ color: C.soft }}>· {p.perfil} · {geo[p.id]?.length ? ago(geo[p.id].at(-1)?.at || p.lastSeen) : 'sin ubicación'}</span>
                  </div>
                  {sinUbicacion(p, geo[p.id]) && <span style={{ display: 'inline-block', marginTop: 3, padding: '1px 6px', borderRadius: 5, background: C.danger, color: '#fff', fontSize: 9.5, fontWeight: 700 }}>Sin ubicación &gt; 30 min</span>}
                </div>
              </div>
            ))}
            {!listed.length && <div style={{ fontSize: 11.5, color: C.soft, padding: 10 }}>Sin resultados</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

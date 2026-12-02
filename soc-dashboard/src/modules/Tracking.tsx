import type { CSSProperties } from 'react';
import { useApp } from '../store/AppStore';
import { usePeople } from '../store/people';
import { initialsOf } from '../lib/avatar';
import { C } from '../lib/theme';
import { card, input } from '../components/ui';

const statusColors: Record<string, string> = { online: C.success, idle: C.warning, offline: '#3a4460' };

/**
 * Map backgrounds drawn purely with CSS gradients (no map API / tiles), ported from the prototype:
 * "mapa" imitates a street map (water, park, avenue, street grid); "satelite" a dark aerial view.
 */
const mapBackground = (mode: string) => mode === 'satelite'
  ? 'radial-gradient(circle at 30% 25%,#24402c,transparent 40%), radial-gradient(circle at 70% 60%,#1e3a28,transparent 45%), linear-gradient(160deg,#12200f,#1a2d18 40%,#152a1c)'
  : 'radial-gradient(ellipse 320px 210px at 80% 18%,#a7ddf7 0%,#a7ddf7 58%,transparent 62%), radial-gradient(ellipse 240px 170px at 18% 78%,#c8e7bd 0%,#c8e7bd 55%,transparent 60%), linear-gradient(115deg,transparent 42%,#fbdf90 43%,#fbdf90 45.5%,transparent 46.5%), repeating-linear-gradient(0deg,transparent,transparent 45px,#dcdfd6 46px,#dcdfd6 47px), repeating-linear-gradient(90deg,transparent,transparent 45px,#dcdfd6 46px,#dcdfd6 47px), #f2f0eb';

/** Radar Operativo: live GPS tracking of supervisors/agents with trail of the selected person. */
export default function Tracking() {
  const { state: s, setState } = useApp();
  const { people, trails } = usePeople();
  const role: string = s.trackingRole || 'supervisores';
  const search: string = s.trackingSearch || '';
  const mapMode: string = s.mapMode || 'mapa';
  const selectedId: number = s.selectedPersonId;

  const roleBtn = (r: string): CSSProperties => ({ padding: '7px 14px', borderRadius: 8, border: `1px solid ${role === r ? C.primary : C.border}`, background: role === r ? C.primary : C.bg, color: role === r ? '#fff' : C.soft, fontSize: 12, fontWeight: 600, cursor: 'pointer' });
  const modeBtn = (m: string): CSSProperties => ({ padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer', background: mapMode === m ? C.primary : 'transparent', color: mapMode === m ? '#fff' : C.soft });

  const rolePeople = people.filter(p => p.role === role);
  const listed = rolePeople.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  const selected = people.find(p => p.id === selectedId);
  const trail = trails[selectedId];
  const trailPoints = trail ? trail.map(([top, left]) => `${left},${top}`).join(' ') : null;

  return (
    <div>
      <h4 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-map-pin-user-line" style={{ color: C.success }} />Tracking de usuarios</h4>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', ...card, padding: '12px 16px', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setState({ trackingRole: 'supervisores' })} style={roleBtn('supervisores')}><i className="ri-shield-user-fill" style={{ marginRight: 5 }} />Supervisores</button>
          <button onClick={() => setState({ trackingRole: 'agentes' })} style={roleBtn('agentes')}><i className="ri-user-location-fill" style={{ marginRight: 5 }} />Agentes</button>
        </div>
        <div style={{ fontSize: 12, color: C.soft }}>Seleccionado: <strong style={{ color: C.text }}>{selected?.name || '—'}</strong></div>
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: '2.6 1 420px', height: 520, position: 'relative', borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.border}`, background: mapBackground(mapMode) }}>
          <div style={{ position: 'absolute', top: 12, left: 12, background: '#0e1526cc', border: `1px solid ${C.border}`, borderRadius: 8, padding: 4, display: 'flex', gap: 4, zIndex: 3 }}>
            <span onClick={() => setState({ mapMode: 'mapa' })} style={modeBtn('mapa')}>Mapa</span>
            <span onClick={() => setState({ mapMode: 'satelite' })} style={modeBtn('satelite')}>Satélite</span>
          </div>
          <div style={{ position: 'absolute', top: 12, right: 12, background: '#0e1526cc', border: `1px solid ${C.border}`, borderRadius: 8, padding: '5px 10px', fontSize: 10.5, color: C.soft, display: 'flex', alignItems: 'center', gap: 6, zIndex: 3 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: C.success, animation: 'pulseDot 1.4s infinite' }} />GPS del dispositivo · recorrido en vivo
          </div>
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 1 }} viewBox="0 0 100 100" preserveAspectRatio="none">
            {trailPoints && <polyline points={trailPoints} fill="none" stroke={C.primary} strokeWidth={3} strokeDasharray="8,5" vectorEffect="non-scaling-stroke" />}
          </svg>
          {rolePeople.map(p => {
            const t = trails[p.id];
            if (!t?.length) return null; // no GPS position reported yet
            const [top, left] = t[t.length - 1];
            const active = selectedId === p.id;
            const color = statusColors[p.status];
            return (
              <div key={p.id} title={p.name} onClick={() => setState({ selectedPersonId: p.id })}
                style={{ position: 'absolute', top: `${top}%`, left: `${left}%`, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2, cursor: 'pointer', transform: 'translate(-50%,-50%)' }}>
                <span style={{ position: 'absolute', width: 28, height: 28, borderRadius: '50%', background: `${color}55`, animation: 'pulseDot 1.6s infinite' }} />
                <div style={{ position: 'relative', fontSize: 11, fontWeight: 700, color: '#fff', background: active ? color : '#22304a', borderRadius: '50%', width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `2px solid ${color}`, boxShadow: '0 0 0 2px #0e1526' }}>{initialsOf(p.name)}</div>
              </div>
            );
          })}
        </div>

        <div style={{ flex: '1 1 240px', height: 520, background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <input placeholder="Buscar nombre o alias..." value={search} onChange={e => setState({ trackingSearch: e.target.value })} style={{ ...input, margin: 12 }} />
          <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 8px' }}>
            {listed.map(p => (
              <div key={p.id} onClick={() => setState({ selectedPersonId: p.id })} style={{ padding: '9px 10px', borderRadius: 8, marginBottom: 4, cursor: 'pointer', background: selectedId === p.id ? C.hover : 'transparent' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>{p.name}</span>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: statusColors[p.status] }} />
                </div>
                <div style={{ fontSize: 10.5, color: C.soft }}>{p.role === 'agentes' ? 'Agente' : 'Supervisor'} · {p.status === 'online' ? 'hace 8s' : p.status === 'idle' ? 'hace 4 min' : 'sin señal'}</div>
              </div>
            ))}
            {!listed.length && <div style={{ fontSize: 11.5, color: C.soft, padding: 10 }}>Sin resultados</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

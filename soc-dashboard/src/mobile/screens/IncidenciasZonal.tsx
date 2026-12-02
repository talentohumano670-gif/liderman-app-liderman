/**
 * Líder Zonal — Incidencias del equipo. The detail view shows all data and photos, an
 * "Observación del Líder Zonal" (max 500) and the "Concluido / Revisado" action, which sends
 * `incidencia:finalizar` (only Líder Zonal may close incidents; the SOC records date, who and time taken).
 */
import { useMemo, useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import type { Json } from '../store';
import { ScreenHeader, badge } from './M2_shared';

const estadoColor = (e: string) => (e === 'Finalizado' ? C.success : e === 'En Revisión' ? C.primary : C.warning);

export default function IncidenciasZonal({ go }: { go: (screen: string) => void }) {
  const { boot, pending, enqueue, hasPendingUpdate, session } = useMobile();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [obs, setObs] = useState('');

  // Server records + incidents captured on this phone and not yet synced.
  const rows: Json[] = useMemo(() => {
    const server: Json[] = boot?.incidencias || [];
    const local = pending('incidencia').filter(op => !server.some(s => s._uuid === op.uuid)).map(op => ({
      ...op.data, _uuid: op.uuid, agente: session?.user.nombres, estado: 'Activo', _local: true,
      fecha: new Date(op.at).toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil' }), hora: new Date(op.at).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Guayaquil' }),
    }));
    const finalizarOps = pending('incidencia', 'finalizar');
    return [...local, ...server].map(i => {
      const fin = i._uuid && finalizarOps.find(o => o.ref === i._uuid);
      return fin ? { ...i, estado: 'Finalizado', observacionLider: fin.data.observacion || i.observacionLider, _pendingSync: true } : i;
    });
  }, [boot, pending, session]);

  const keyOf = (i: Json, idx: number) => i._uuid || `seed-${idx}`;
  const activeIdx = rows.findIndex((r, idx) => keyOf(r, idx) === activeKey);
  const active = activeIdx >= 0 ? rows[activeIdx] : null;

  const concluir = () => {
    if (!active?._uuid) return;
    enqueue('incidencia', 'finalizar', { observacion: obs.trim() }, active._uuid);
    setObs('');
  };

  return (
    <div style={{ position: 'relative', minHeight: '100%' }}>
      <ScreenHeader title="Incidencias del Equipo" onBack={() => go('home')} />
      <div style={{ padding: '14px 16px' }}>
        {rows.map((i, idx) => (
          <div key={keyOf(i, idx)} role="button" onClick={() => { setActiveKey(keyOf(i, idx)); setObs(''); }} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12, marginBottom: 10, cursor: 'pointer' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 4, gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{i.asunto}</span>
              <span style={badge(estadoColor(i.estado))}>{i.estado}</span>
            </div>
            <div style={{ fontSize: 10.5, color: C.soft }}>Agente: {i.agente} · {i.fecha} {i.hora}{i.unidad ? ` · ${i.unidad}` : ''}</div>
            {i.comentario && <div style={{ fontSize: 10.5, color: C.soft, marginTop: 2 }}>{i.comentario}</div>}
            {i.fechaRevision && <div style={{ fontSize: 10, color: C.dim, marginTop: 6 }}>Revisada {i.fechaRevision} por {i.supervisorRevision}</div>}
            {i._pendingSync && <div style={{ fontSize: 10, color: C.warning, marginTop: 6 }}><i className="ri-time-line" /> Pendiente de sincronizar</div>}
          </div>
        ))}
        {!rows.length && <div style={{ fontSize: 12, color: C.soft, textAlign: 'center', padding: 24 }}>No hay incidencias registradas.</div>}
      </div>

      {active && (
        <div style={{ position: 'fixed', inset: 0, background: C.bg, zIndex: 60, overflowY: 'auto', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <ScreenHeader title="Detalle de Incidencia" icon="ri-close-line" onBack={() => setActiveKey(null)} />
          <div style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 10, gap: 8 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>{active.asunto}</span>
              <span style={badge(estadoColor(active.estado))}>{active.estado}</span>
            </div>
            <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 12, marginBottom: 14 }}>
              {([['Agente', active.agente], ['Categoría', active.categoria], ['Subcategoría', active.subcategoria], ['Prioridad', active.prioridad], ['Departamento', active.departamento], ['Área', active.area], ['Unidad', active.unidad], ['Fecha / Hora', `${active.fecha || ''} ${active.hora || ''}`]] as [string, string][])
                .filter(([, v]) => v && String(v).trim())
                .map(([k, v], n, arr) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '6px 0', borderBottom: n < arr.length - 1 ? `1px solid ${C.border}` : 'none' }}>
                    <span style={{ fontSize: 11, color: C.soft }}>{k}</span><span style={{ fontSize: 12, fontWeight: 600, textAlign: 'right' }}>{v}</span>
                  </div>
                ))}
            </div>
            <div style={{ fontSize: 11, color: C.soft, marginBottom: 6 }}>Comentario</div>
            <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 12, fontSize: 12.5, marginBottom: 16 }}>{active.comentario || '—'}</div>
            <div style={{ fontSize: 11, color: C.soft, marginBottom: 8 }}>Fotografías</div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
              {(active.fotos || []).map((f: string, n: number) => (
                <a key={n} href={f} target="_blank" rel="noreferrer" style={{ width: 76, height: 76, borderRadius: 9, background: C.card, border: `1px solid ${C.border}`, overflow: 'hidden', display: 'block' }}>
                  <img src={f} alt={`Foto ${n + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </a>
              ))}
              {!(active.fotos || []).length && <span style={{ fontSize: 11, color: C.dim }}>Sin fotografías</span>}
            </div>

            {active.estado !== 'Finalizado' && (
              <>
                <label htmlFor="obs-lider" style={{ fontSize: 11, color: C.soft }}>Observación del Líder Zonal</label>
                <textarea id="obs-lider" value={obs} onChange={e => setObs(e.target.value.slice(0, 500))} maxLength={500} rows={3} placeholder="Máximo 500 caracteres"
                  style={{ width: '100%', margin: '4px 0', padding: '9px 10px', background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, boxSizing: 'border-box', resize: 'vertical' }} />
                <div style={{ textAlign: 'right', fontSize: 9.5, color: C.dim, marginBottom: 10 }}>{obs.length}/500</div>
                <button onClick={concluir} disabled={!active._uuid || hasPendingUpdate(active._uuid, 'finalizar')}
                  style={{ width: '100%', padding: 13, border: 'none', borderRadius: 10, background: C.success, color: '#04231a', fontSize: 13, fontWeight: 700, cursor: active._uuid ? 'pointer' : 'not-allowed', opacity: active._uuid ? 1 : 0.5 }}>
                  Concluido / Revisado
                </button>
                {!active._uuid && <div style={{ fontSize: 10.5, color: C.soft, textAlign: 'center', marginTop: 8 }}>Registro histórico: su cierre se gestiona desde el SOC.</div>}
              </>
            )}
            {active.observacionLider && (
              <div style={{ marginTop: 10, background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 10.5, color: C.soft, marginBottom: 4 }}>Observación del Líder Zonal</div>
                <div style={{ fontSize: 12 }}>{active.observacionLider}</div>
              </div>
            )}
            {active._pendingSync && <div style={{ textAlign: 'center', fontSize: 11, color: C.warning, marginTop: 10 }}>Concluida en este equipo · se enviará al SOC al tener conexión</div>}
            {active.fechaFinalizada && <div style={{ textAlign: 'center', fontSize: 11, color: C.dim, marginTop: 10 }}>Finalizada {active.fechaFinalizada} por {active.finalizadoPor}{active.tiempoFinalizado ? ` · ${active.tiempoFinalizado}` : ''}</div>}
            {!active.fechaFinalizada && active.fechaRevision && <div style={{ textAlign: 'center', fontSize: 11, color: C.dim, marginTop: 10 }}>Revisada {active.fechaRevision} por {active.supervisorRevision}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

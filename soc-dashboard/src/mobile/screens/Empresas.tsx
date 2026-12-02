/**
 * Líder Zonal — Empresas: the leader's clients as logo icons. Opening one shows, per unidad, the assigned
 * agents (Activo / Turno Finalizado), rondas done vs not done today and the incidents pending review.
 */
import { useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import type { Json } from '../store';
import { ClienteIcon, ScreenHeader, estadoAgenteBadge } from './M2_shared';

const hoy = () => new Date().toLocaleDateString('es-EC', { day: '2-digit', month: '2-digit', timeZone: 'America/Guayaquil' });

export default function Empresas({ go }: { go: (screen: string) => void }) {
  const { boot, hasPendingUpdate } = useMobile();
  const [activeId, setActiveId] = useState<number | null>(null);
  const zonal: Json[] = boot?.zonal || [];
  const active = zonal.find(c => c.id === activeId);
  const rondas: Json[] = boot?.rondas || [];
  const incidencias: Json[] = boot?.incidencias || [];

  return (
    <div>
      <ScreenHeader title={active ? active.nombre : 'Empresas a Cargo'} onBack={() => (active ? setActiveId(null) : go('home'))} />

      {!active && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(100px,1fr))', gap: 14, padding: 16 }}>
          {zonal.map(c => (
            <div key={c.id} role="button" onClick={() => setActiveId(c.id)} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: '14px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, cursor: 'pointer', textAlign: 'center' }}>
              <ClienteIcon nombre={c.nombre} logo={c.logo} />
              <div style={{ fontSize: 10.5, fontWeight: 600, lineHeight: 1.2 }}>{c.nombre}</div>
              <div style={{ fontSize: 9, color: C.soft }}>{c.unidades.length} unidad(es)</div>
            </div>
          ))}
          {!zonal.length && <div style={{ gridColumn: '1/-1', fontSize: 12, color: C.soft, textAlign: 'center', padding: 24 }}>No tiene empresas asignadas en el SOC.</div>}
        </div>
      )}

      {active && (
        <div style={{ padding: 16 }}>
          {active.unidades.map((u: Json) => {
            const puntos: Json[] = u.puntosRonda || [];
            const delUnidad = rondas.filter(r => (r.unidad === u.nominativo || r.cliente === u.nominativo) && (!r.fecha || r.fecha === hoy()));
            const pendientes = incidencias.filter(i => i.unidad === u.nominativo && i.estado !== 'Finalizado' && !(i._uuid && hasPendingUpdate(i._uuid, 'finalizar'))).length;
            return (
              <div key={u.id} style={{ marginBottom: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 700 }}><i className="ri-building-line" style={{ marginRight: 6, color: C.primary }} />{u.nominativo}</span>
                  {u.zona && <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10, background: `${C.primary}26`, color: C.primary }}>{u.zona}</span>}
                </div>
                {(u.agentes || []).map((a: Json) => {
                  const hechas = delUnidad.filter(r => r.agente === a.nombres && /FINALIZADA|FUERA DE HORARIO/.test(r.estado || ''));
                  const marcados = new Set(hechas.map(r => r.punto));
                  const noMarcados = puntos.filter(p => !marcados.has(p.nombre)).map(p => p.nombre);
                  return (
                    <div key={a.id} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12, marginBottom: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 8, gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 700 }}>{a.nombres}</span>
                        <span style={estadoAgenteBadge(!!a.activo)}>{a.activo ? 'Activo' : 'Turno Finalizado'}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 14, marginBottom: 6 }}>
                        <div style={{ fontSize: 10.5, color: C.success }}>{hechas.length} rondas hechas</div>
                        <div style={{ fontSize: 10.5, color: C.danger }}>{noMarcados.length} no hechas</div>
                      </div>
                      {noMarcados.length > 0 && <div style={{ fontSize: 10, color: C.danger }}>Puntos sin marcar: {noMarcados.join(', ')}</div>}
                    </div>
                  );
                })}
                {!(u.agentes || []).length && <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}>Sin agentes asignados.</div>}
                <div role="button" onClick={() => go('incidencias-zonal')} style={{ background: C.card, border: `1px solid ${pendientes ? C.danger : C.border}`, borderRadius: 10, padding: 12, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                  <i className="ri-error-warning-line" style={{ fontSize: 20, color: pendientes ? C.danger : C.soft }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: pendientes ? C.danger : C.soft }}>{pendientes} incidencia(s) pendiente(s)</div>
                    <div style={{ fontSize: 10, color: C.soft }}>Por revisión en esta unidad</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

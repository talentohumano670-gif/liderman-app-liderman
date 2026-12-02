/**
 * Líder Zonal — Inicio: counters (agentes / clientes / unidades a cargo) and the
 * Cliente + Unidad filters. Assigned agents (faces) appear only after both are chosen.
 */
import { useMemo, useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import type { Json } from '../store';
import { AgentFace, zonalCounts } from './M2_shared';

const select: React.CSSProperties = { flex: 1, minWidth: 0, padding: '10px 10px', background: C.card, border: `1px solid ${C.border}`, borderRadius: 9, color: C.text, fontSize: 16 };

/** The 3-counter card shown above the pánico/emergencia/llamada buttons. */
export function ZonalStats() {
  const { boot } = useMobile();
  const n = zonalCounts(boot);
  const cell = (value: number, label: string, color: string, mid = false) => (
    <div style={{ textAlign: 'center', ...(mid ? { borderLeft: `1px solid ${C.border}`, borderRight: `1px solid ${C.border}` } : {}) }}>
      <div style={{ fontSize: 20, fontWeight: 800, color }}>{value}</div>
      <div style={{ fontSize: 9.5, color: C.soft, marginTop: 2 }}>{label}</div>
    </div>
  );
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: 14, marginBottom: 18, position: 'relative' }}>
      {cell(n.agentes, 'Agentes a Cargo', C.success)}
      {cell(n.clientes, 'Clientes a Cargo', C.primary, true)}
      {cell(n.unidades, 'Unidades a Cargo', C.warning)}
    </div>
  );
}

export default function ZonalHome({ showStats = false }: { go?: (screen: string) => void; showStats?: boolean }) {
  const { boot } = useMobile();
  const [clienteId, setClienteId] = useState('');
  const [unidadId, setUnidadId] = useState('');
  const zonal: Json[] = useMemo(() => boot?.zonal || [], [boot]);
  const cliente = zonal.find(c => String(c.id) === clienteId);
  const unidad = cliente?.unidades.find((u: Json) => String(u.id) === unidadId);

  return (
    <div style={{ position: 'relative' }}>
      {showStats && <ZonalStats />}
      <div style={{ fontSize: 11, color: C.soft, marginBottom: 8 }}>Agentes Asignados</div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        <select aria-label="Cliente" value={clienteId} onChange={e => { setClienteId(e.target.value); setUnidadId(''); }} style={select}>
          <option value="">Cliente</option>
          {zonal.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <select aria-label="Unidad" value={unidadId} onChange={e => setUnidadId(e.target.value)} disabled={!cliente} style={{ ...select, opacity: cliente ? 1 : 0.6 }}>
          <option value="">Unidad</option>
          {(cliente?.unidades || []).map((u: Json) => <option key={u.id} value={u.id}>{u.nominativo}</option>)}
        </select>
      </div>
      {!zonal.length && <div style={{ fontSize: 11.5, color: C.soft, marginBottom: 16 }}>No tiene clientes asignados en el SOC.</div>}
      {unidad && (
        (unidad.agentes || []).length
          ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 16 }}>
              {unidad.agentes.map((a: Json) => <AgentFace key={a.id} nombres={a.nombres} foto={a.foto} activo={!!a.activo} />)}
            </div>
          : <div style={{ fontSize: 11.5, color: C.soft, marginBottom: 16 }}>Esta unidad no tiene agentes asignados.</div>
      )}
    </div>
  );
}

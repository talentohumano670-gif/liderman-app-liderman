import { useMemo, useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import type { Json } from '../store';
import { Badge, Fab, FormPanel, ScreenHeader, card, empty, fechaLocal, field, lbl, primaryBtn } from './M1_ui';
import type { ScreenProps } from './M1_ui';

/** dd/mm/yyyy or yyyy-mm-dd → Date (local midnight). */
const parseFecha = (s?: string) => {
  if (!s || s === '—') return null;
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const n = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return n ? new Date(+n[1], +n[2] - 1, +n[3]) : null;
};

interface Row { uuid?: string; asunto: string; deQuien: string; aQuien: string; fechaRecibido: string; fechaFinalizacion: string; agenteEntrega: string; agenteRecepta: string; estado: string; pending?: boolean }

/** Consignas: received date and the delivering agent are automatic; delay days are computed, not editable. */
export default function Consignas({ go }: ScreenProps) {
  const { boot, session, queue, enqueue } = useMobile();
  const user = session!.user;
  const [form, setForm] = useState<{ asunto: string; deQuien: string; aQuien: string; fechaFinalizacion: string } | null>(null);
  const [error, setError] = useState('');

  const rows: Row[] = useMemo(() => {
    const server: Json[] = boot?.consignas || [];
    const ids = new Set(server.map(c => c._uuid).filter(Boolean));
    const local: Row[] = queue.filter(o => o.tipo === 'consigna' && o.action === 'create' && !ids.has(o.uuid)).reverse().map(o => ({
      uuid: o.uuid, asunto: o.data.asunto, deQuien: o.data.deQuien, aQuien: o.data.aQuien, fechaRecibido: fechaLocal(o.at),
      fechaFinalizacion: o.data.fechaFinalizacion ? o.data.fechaFinalizacion.split('-').reverse().join('/') : '—',
      agenteEntrega: o.data.agenteEntrega, agenteRecepta: '', estado: 'Pendiente', pending: true,
    }));
    const mapped: Row[] = server.map(c => ({
      uuid: c._uuid, asunto: c.Asunto, deQuien: c['De Quién'], aQuien: c['A Quién'], fechaRecibido: c['Fecha Recibido'], fechaFinalizacion: c['Fecha Finalización'],
      agenteEntrega: c['Agente Entregó'], agenteRecepta: c['Agente Receptó'] !== '—' ? c['Agente Receptó'] : '', estado: c.Estado,
    }));
    return [...local, ...mapped].map(r => (r.uuid && queue.some(o => o.ref === r.uuid && o.action === 'finalizar') ? { ...r, estado: 'Finalizada' } : r));
  }, [boot, queue]);

  const save = () => {
    if (!form) return;
    if (!form.asunto.trim() || !form.aQuien.trim()) { setError('Asunto y a quién entregar son obligatorios.'); return; }
    enqueue('consigna', 'create', { ...form, asunto: form.asunto.trim(), agenteEntrega: user.nombres, agenteRecepta: '' });
    setForm(null); setError('');
  };

  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  return (
    <div>
      <ScreenHeader title="Consignas" onBack={() => go('home')} />
      <div style={{ padding: '14px 16px' }}>
        {rows.map((c, i) => {
          const venc = parseFecha(c.fechaFinalizacion);
          const dias = c.estado !== 'Finalizada' && venc ? Math.max(0, Math.floor((hoy.getTime() - venc.getTime()) / 86400000)) : 0;
          const estado = dias > 0 ? 'Retrasada' : c.estado;
          const color = estado === 'Finalizada' ? C.success : estado === 'Retrasada' ? C.danger : C.warning;
          return (
            <div key={c.uuid || i} style={card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6, gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{c.asunto}</span>
                <Badge color={color}>{estado}</Badge>
              </div>
              <div style={{ fontSize: 10.5, color: C.soft }}>De: {c.deQuien || '—'} → Para: {c.aQuien || '—'}</div>
              <div style={{ fontSize: 10.5, color: C.soft, marginTop: 2 }}>Recibido: {c.fechaRecibido} · Vence: {c.fechaFinalizacion || '—'}</div>
              <div style={{ fontSize: 10, color: C.dim, marginTop: 2 }}>Entregó: {c.agenteEntrega || '—'} · Receptó: {c.agenteRecepta || '— (pendiente)'}{c.pending && ' · pendiente de sincronizar'}</div>
              {dias > 0 && <div style={{ marginTop: 8, padding: '6px 9px', background: `${C.danger}1a`, border: `1px solid ${C.danger}`, borderRadius: 7, fontSize: 10.5, color: C.danger }}>{dias} día(s) de retraso</div>}
              {c.estado !== 'Finalizada' && c.uuid && (
                <button onClick={() => enqueue('consigna', 'finalizar', {}, c.uuid)} style={{ marginTop: 10, padding: '7px 12px', border: 'none', borderRadius: 7, background: C.success, color: '#04231a', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Marcar Finalizada</button>
              )}
            </div>
          );
        })}
        {!rows.length && <div style={empty}>Sin consignas registradas.</div>}
      </div>
      <Fab label="Nueva consigna" onClick={() => { setForm({ asunto: '', deQuien: '', aQuien: '', fechaFinalizacion: '' }); setError(''); }} />

      {form && (
        <FormPanel title="Nueva Consigna" onClose={() => setForm(null)}>
          <label style={lbl}>Asunto</label><input value={form.asunto} onChange={e => setForm({ ...form, asunto: e.target.value })} style={field} />
          <label style={lbl}>De Quién (origina la consigna)</label><input value={form.deQuien} onChange={e => setForm({ ...form, deQuien: e.target.value })} style={field} />
          <label style={lbl}>A Quién Entregar</label><input value={form.aQuien} onChange={e => setForm({ ...form, aQuien: e.target.value })} style={field} />
          <label style={lbl}>Fecha de Finalización</label><input type="date" value={form.fechaFinalizacion} onChange={e => setForm({ ...form, fechaFinalizacion: e.target.value })} style={{ ...field, margin: '4px 0 12px' }} />
          <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, padding: '10px 12px', marginBottom: 16 }}>
            <div style={{ fontSize: 10.5, color: C.dim }}>Fecha de recibido: <span style={{ color: C.soft }}>{new Date().toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil' })}</span></div>
            <div style={{ fontSize: 10.5, color: C.dim, marginTop: 3 }}>Agente que entrega: <span style={{ color: C.soft }}>{user.nombres}</span> (automático, no editable)</div>
          </div>
          {error && <div style={{ fontSize: 11, color: C.danger, marginBottom: 10 }}>{error}</div>}
          <button onClick={save} style={primaryBtn()}>Registrar Consigna</button>
        </FormPanel>
      )}
    </div>
  );
}

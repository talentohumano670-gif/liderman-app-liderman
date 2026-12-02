import { useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import { useOnSite } from './M1_data';
import type { Visita } from './M1_data';
import { Badge, Fab, FormPanel, PhotoSlots, ScreenHeader, card, empty, field, lbl, primaryBtn } from './M1_ui';
import type { ScreenProps } from './M1_ui';

const emptyForm = { nombres: '', cedula: '', area: '', responsable: '', empresa: '', observacion: '' };

/** Bitácora General — visitantes: ingreso (stays "En instalaciones") until the agent registers the salida. */
export default function General({ go }: ScreenProps) {
  const { enqueue } = useMobile();
  const { visitas } = useOnSite();
  const [form, setForm] = useState<typeof emptyForm | null>(null);
  const [fotos, setFotos] = useState<string[]>([]);
  const [salida, setSalida] = useState<Visita | null>(null);
  const [obs, setObs] = useState('');
  const [fotosSalida, setFotosSalida] = useState<string[]>([]);
  const [error, setError] = useState('');

  const set = (k: keyof typeof emptyForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm(f => ({ ...f!, [k]: e.target.value }));
  const save = () => {
    if (!form) return;
    if (!form.nombres.trim() || !form.cedula.trim()) { setError('Nombres y cédula son obligatorios.'); return; }
    enqueue('visita', 'create', { ...form, fotos });
    setForm(null); setFotos([]); setError('');
  };
  const saveSalida = () => {
    if (!salida?.uuid) return;
    enqueue('visita', 'salida', { observacion: obs, fotos: fotosSalida }, salida.uuid);
    setSalida(null); setObs(''); setFotosSalida([]);
  };

  return (
    <div>
      <ScreenHeader title="Bitácora General" onBack={() => go('home')} />
      <div style={{ padding: '14px 16px' }}>
        {visitas.map((v, i) => (
          <div key={v.uuid || i} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{v.nombres}</div>
                <div style={{ fontSize: 10.5, color: C.soft, marginTop: 2 }}>{v.empresa || '—'} · Visita a {v.responsable || '—'}</div>
                <div style={{ fontSize: 10.5, color: C.soft }}>Área: {v.area || '—'}</div>
                <div style={{ fontSize: 10, color: C.soft, marginTop: 4 }}>Ingreso {v.horaIngreso}{v.horaSalida && ` · Salida ${v.horaSalida}`}{v.pending && ' · pendiente de sincronizar'}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                <Badge color={v.horaSalida ? C.soft : C.success}>{v.horaSalida ? 'Salió' : 'En instalaciones'}</Badge>
                {!v.horaSalida && v.uuid && <i className="ri-eye-line" role="button" aria-label="Registrar salida" onClick={() => setSalida(v)} style={{ fontSize: 20, color: C.primary, cursor: 'pointer', padding: 4 }} />}
              </div>
            </div>
          </div>
        ))}
        {!visitas.length && <div style={{ ...empty, padding: '40px 10px' }}>Sin visitantes registrados hoy.</div>}
      </div>
      <Fab label="Nuevo ingreso" onClick={() => { setForm({ ...emptyForm }); setFotos([]); setError(''); }} />

      {form && (
        <FormPanel title="Nuevo Ingreso — Visitante" onClose={() => setForm(null)}>
          <label style={lbl}>Nombres Completos</label><input value={form.nombres} onChange={set('nombres')} style={field} />
          <label style={lbl}>Cédula</label><input value={form.cedula} onChange={set('cedula')} inputMode="numeric" style={field} />
          <label style={lbl}>Área que Visita</label><input value={form.area} onChange={set('area')} style={field} />
          <label style={lbl}>Responsable a Quien Visita</label><input value={form.responsable} onChange={set('responsable')} style={field} />
          <label style={lbl}>Empresa</label><input value={form.empresa} onChange={set('empresa')} style={field} />
          <label style={lbl}>Observación de Ingreso</label><textarea value={form.observacion} onChange={set('observacion')} rows={3} style={{ ...field, margin: '4px 0 12px', resize: 'vertical' }} />
          <label style={lbl}>Fotos de Ingreso (3) — se abre la cámara</label>
          <PhotoSlots value={fotos} onChange={setFotos} title="Foto de ingreso" />
          {error && <div style={{ fontSize: 11, color: C.danger, marginBottom: 10 }}>{error}</div>}
          <button onClick={save} style={primaryBtn()}>Registrar Ingreso</button>
        </FormPanel>
      )}

      {salida && (
        <FormPanel title={`Registrar Salida — ${salida.nombres}`} onClose={() => setSalida(null)}>
          <label style={lbl}>Observación de Salida</label>
          <textarea value={obs} onChange={e => setObs(e.target.value)} rows={3} style={{ ...field, margin: '4px 0 12px', resize: 'vertical' }} />
          <label style={lbl}>Fotos de Salida (3) — se abre la cámara</label>
          <PhotoSlots value={fotosSalida} onChange={setFotosSalida} title="Foto de salida" />
          <button onClick={saveSalida} style={primaryBtn(C.danger)}>Confirmar Salida</button>
        </FormPanel>
      )}
    </div>
  );
}

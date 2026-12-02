import { useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import { QrScanner, parseQr } from '../Camera';
import { useOnSite } from './M1_data';
import type { Vehiculo } from './M1_data';
import { Badge, FormPanel, PhotoSlots, ScreenHeader, card, empty, field, lbl, primaryBtn } from './M1_ui';
import type { ScreenProps } from './M1_ui';

const TIPOS = ['Visita', 'Externo', 'Interno', 'Taxista', 'Empleado', 'Proveedor', 'Delivery'];
const emptyForm = { placa: '', nombre: '', cedula: '', empresa: '', tipo: 'Visita', observacion: '', qr: '' };

/** Bitácora Vehicular: internal vehicles by QR, visitors by form; salida with observation. */
export default function Vehicular({ go }: ScreenProps) {
  const { enqueue } = useMobile();
  const { vehiculos } = useOnSite();
  const [scan, setScan] = useState(false);
  const [form, setForm] = useState<typeof emptyForm | null>(null);
  const [fotos, setFotos] = useState<string[]>([]);
  const [salida, setSalida] = useState<Vehiculo | null>(null);
  const [obs, setObs] = useState('');
  const [fotosSalida, setFotosSalida] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const set = (k: keyof typeof emptyForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm(f => ({ ...f!, [k]: e.target.value }));

  const onScan = (text: string) => {
    setScan(false);
    const q = parseQr(text);
    // Internal vehicle QR from the SOC: VEH|placa|conductor|empresa (other formats are kept as reference).
    const [placa = '', conductor = '', empresa = ''] = q.kind === 'vehiculo' ? q.parts : [];
    const open = vehiculos.find(v => !v.horaSalida && placa && v.placa === placa.toUpperCase());
    if (open) { setSalida(open); setInfo(`Vehículo ${open.placa} ya está en patio: registre su salida.`); return; }
    setForm({ ...emptyForm, placa: placa.toUpperCase(), nombre: conductor, empresa, tipo: 'Interno', qr: text });
    setInfo(q.kind === 'vehiculo' ? 'QR de vehículo interno leído. Verifique y registre el ingreso.' : 'QR leído. Complete los datos del vehículo.');
  };
  const save = () => {
    if (!form) return;
    if (!form.placa.trim()) { setError('La placa es obligatoria.'); return; }
    enqueue('vehiculo', 'create', { ...form, placa: form.placa.trim().toUpperCase(), fotos });
    setForm(null); setFotos([]); setError(''); setInfo('');
  };
  const saveSalida = () => {
    if (!salida?.uuid) return;
    enqueue('vehiculo', 'salida', { observacion: obs, fotos: fotosSalida }, salida.uuid);
    setSalida(null); setObs(''); setFotosSalida([]); setInfo('');
  };

  return (
    <div>
      <ScreenHeader title="Bitácora Vehicular" onBack={() => go('home')} />
      <div style={{ padding: '14px 16px', display: 'flex', gap: 8 }}>
        <button onClick={() => setScan(true)} style={{ flex: 1, padding: 10, border: 'none', borderRadius: 10, background: C.success, color: '#04231a', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}><i className="ri-qr-scan-2-line" style={{ marginRight: 5 }} />Escanear QR</button>
        <button onClick={() => { setForm({ ...emptyForm }); setFotos([]); setError(''); setInfo(''); }} style={{ flex: 1, padding: 10, border: 'none', borderRadius: 10, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}><i className="ri-add-line" style={{ marginRight: 5 }} />Registro Visita</button>
      </div>
      <div style={{ padding: '0 16px 16px' }}>
        {vehiculos.map((v, i) => (
          <div key={v.uuid || i} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{v.placa}</div>
                <div style={{ fontSize: 10.5, color: C.soft, marginTop: 2 }}>{v.nombre || '—'} · {v.tipo || '—'}</div>
                <div style={{ fontSize: 10.5, color: C.soft }}>{v.empresa || '—'}</div>
                <div style={{ fontSize: 10, color: C.soft, marginTop: 4 }}>Ingreso {v.horaIngreso}{v.horaSalida && ` · Salida ${v.horaSalida}`}{v.pending && ' · pendiente de sincronizar'}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                <Badge color={v.horaSalida ? C.soft : C.success}>{v.horaSalida ? 'Salió' : 'En patio'}</Badge>
                {!v.horaSalida && v.uuid && <i className="ri-eye-line" role="button" aria-label="Registrar salida" onClick={() => setSalida(v)} style={{ fontSize: 20, color: C.primary, cursor: 'pointer', padding: 4 }} />}
              </div>
            </div>
          </div>
        ))}
        {!vehiculos.length && <div style={empty}>Sin vehículos registrados hoy.</div>}
      </div>

      {scan && <QrScanner title="Escanear QR de vehículo interno" onResult={onScan} onClose={() => setScan(false)} />}

      {form && (
        <FormPanel title="Nuevo Ingreso — Vehículo" onClose={() => setForm(null)}>
          {info && <div style={{ fontSize: 11, color: C.success, marginBottom: 10 }}>{info}</div>}
          <label style={lbl}>Placa</label><input value={form.placa} onChange={set('placa')} autoCapitalize="characters" style={field} />
          <label style={lbl}>Nombre de la Visita</label><input value={form.nombre} onChange={set('nombre')} style={field} />
          <label style={lbl}>Cédula del Conductor</label><input value={form.cedula} onChange={set('cedula')} inputMode="numeric" style={field} />
          <label style={lbl}>Empresa</label><input value={form.empresa} onChange={set('empresa')} style={field} />
          <label style={lbl}>Tipo</label>
          <select value={form.tipo} onChange={set('tipo')} style={field}>{TIPOS.map(t => <option key={t} value={t}>{t}</option>)}</select>
          <label style={lbl}>Observación de Ingreso</label><textarea value={form.observacion} onChange={set('observacion')} rows={3} style={{ ...field, margin: '4px 0 12px', resize: 'vertical' }} />
          <label style={lbl}>Fotos de Ingreso (3) — se abre la cámara</label>
          <PhotoSlots value={fotos} onChange={setFotos} title="Foto del vehículo" />
          {error && <div style={{ fontSize: 11, color: C.danger, marginBottom: 10 }}>{error}</div>}
          <button onClick={save} style={primaryBtn()}>Registrar Ingreso</button>
        </FormPanel>
      )}

      {salida && (
        <FormPanel title={`Registrar Salida — ${salida.placa}`} onClose={() => { setSalida(null); setInfo(''); }}>
          {info && <div style={{ fontSize: 11, color: C.warning, marginBottom: 10 }}>{info}</div>}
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

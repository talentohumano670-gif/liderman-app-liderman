import { useMemo, useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import { CameraCapture } from '../Camera';
import { Dialog, FormPanel, ScreenHeader, field, horaLocal, lbl, primaryBtn } from './M1_ui';
import type { ScreenProps } from './M1_ui';

/** Asistencia: ingreso and salida each require a live selfie (camera opens automatically). */
export default function Asistencia({ go }: ScreenProps) {
  const { boot, session, queue, enqueue } = useMobile();
  const user = session!.user;
  const [form, setForm] = useState<{ nombre: string; cedula: string } | null>(null);
  const [selfie, setSelfie] = useState('');
  const [camera, setCamera] = useState<'ingreso' | 'salida' | null>(null);
  const [salidaOpen, setSalidaOpen] = useState(false);
  const [selfieSalida, setSelfieSalida] = useState('');

  // Active record: a pending local ingreso, or the server's active one; closed if a salida is queued.
  const activa = useMemo(() => {
    const local = [...queue].reverse().find(o => o.tipo === 'asistencia' && o.action === 'create');
    const rec = local
      ? { uuid: local.uuid, nombre: local.data.nombre, cedula: local.data.cedula, horaIngreso: horaLocal(local.at) }
      : boot?.asistenciaActiva ? { uuid: boot.asistenciaActiva._uuid, nombre: boot.asistenciaActiva.nombre, cedula: boot.asistenciaActiva.cedula, horaIngreso: boot.asistenciaActiva.horaIngreso } : null;
    if (!rec || queue.some(o => o.tipo === 'asistencia' && o.action === 'salida' && o.ref === rec.uuid)) return null;
    return rec;
  }, [queue, boot]);

  const historial = useMemo(() => queue.filter(o => o.tipo === 'asistencia' && o.action === 'salida').map(o => {
    const ing = queue.find(x => x.uuid === o.ref && x.action === 'create');
    return { nombre: ing?.data.nombre || user.nombres, horaIngreso: ing ? horaLocal(ing.at) : '—', horaSalida: horaLocal(o.at) };
  }).reverse().concat(
    // Finished shifts already on the server.
    (boot?.asistenciaHistorial || []).filter((a: { estado: string }) => a.estado !== 'Activo')
      .map((a: { nombre: string; fecha: string; horaIngreso: string; horaSalida: string }) => ({ nombre: a.nombre, horaIngreso: `${a.fecha} ${a.horaIngreso}`, horaSalida: a.horaSalida })),
  ), [queue, user.nombres, boot]);

  const openIngreso = () => { setForm({ nombre: user.nombres, cedula: user.cedula || '' }); setSelfie(''); setCamera('ingreso'); };
  const canIngreso = !!(form?.nombre.trim() && form?.cedula.trim() && selfie);
  const confirmIngreso = () => {
    if (!form || !canIngreso) return;
    enqueue('asistencia', 'create', { nombre: form.nombre.trim(), cedula: form.cedula.trim(), foto: selfie });
    setForm(null); setSelfie('');
  };
  const confirmSalida = () => {
    if (!activa?.uuid || !selfieSalida) return;
    enqueue('asistencia', 'salida', { foto: selfieSalida }, activa.uuid);
    setSalidaOpen(false); setSelfieSalida('');
  };

  const selfieBox = (src: string, onClick: () => void) => (
    <div role="button" aria-label="Tomar selfie" onClick={onClick} style={{ width: 84, height: 84, borderRadius: 10, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.bg, border: `1px dashed ${C.border}`, cursor: 'pointer', margin: '6px 0 14px' }}>
      {src ? <img src={src} alt="Selfie" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <i className="ri-camera-fill" style={{ fontSize: 20, color: C.soft }} />}
    </div>
  );

  return (
    <div>
      <ScreenHeader title="Asistencia" onBack={() => go('home')} />
      <div style={{ padding: 16 }}>
        {activa ? (
          <div style={{ background: C.card, border: `1px solid ${C.success}`, borderRadius: 12, padding: 14, marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{activa.nombre}</div>
                <div style={{ fontSize: 10.5, color: C.soft, marginTop: 2 }}>CI {activa.cedula}</div>
                <div style={{ fontSize: 10, color: C.soft, marginTop: 4 }}>Ingreso {activa.horaIngreso}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 700, background: `${C.success}26`, color: C.success }}>En instalaciones</span>
                <i className="ri-eye-line" role="button" aria-label="Dar de baja ingreso" onClick={() => { setSelfieSalida(''); setSalidaOpen(true); setCamera('salida'); }} style={{ fontSize: 20, color: C.primary, cursor: 'pointer', padding: 4 }} />
              </div>
            </div>
          </div>
        ) : (
          <button onClick={openIngreso} style={{ ...primaryBtn(), padding: 14, borderRadius: 12, marginBottom: 16 }}><i className="ri-login-box-line" style={{ marginRight: 6 }} />Registrar Ingreso</button>
        )}
        <div style={{ fontSize: 11, color: C.soft, marginBottom: 8 }}>Historial</div>
        {historial.map((h, i) => (
          <div key={i} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 12px', marginBottom: 8 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>{h.nombre}</div>
            <div style={{ fontSize: 10, color: C.soft, marginTop: 2 }}>Ingreso {h.horaIngreso} · Salida {h.horaSalida}</div>
          </div>
        ))}
        {!historial.length && <div style={{ textAlign: 'center', padding: '20px 10px', color: C.dim, fontSize: 11.5 }}>Aún no hay registros finalizados.</div>}
      </div>

      {form && camera !== 'ingreso' && (
        <Dialog>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Registrar Ingreso</div>
          <label style={lbl}>Nombre Completo</label>
          <input value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} style={{ ...field, background: C.bg }} />
          <label style={lbl}>Cédula</label>
          <input value={form.cedula} onChange={e => setForm({ ...form, cedula: e.target.value })} inputMode="numeric" style={{ ...field, background: C.bg, margin: '4px 0 12px' }} />
          <label style={lbl}>Foto Selfie de Ingreso (obligatoria) — se abre la cámara</label>
          {selfieBox(selfie, () => setCamera('ingreso'))}
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setForm(null)} style={{ flex: 1, padding: 10, border: `1px solid ${C.border}`, borderRadius: 8, background: 'transparent', color: C.soft, fontSize: 12, cursor: 'pointer' }}>Cancelar</button>
            <button onClick={confirmIngreso} disabled={!canIngreso} style={{ flex: 1, padding: 10, border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: canIngreso ? 'pointer' : 'not-allowed', background: canIngreso ? C.primary : C.border, color: '#fff' }}>Confirmar</button>
          </div>
        </Dialog>
      )}

      {salidaOpen && camera !== 'salida' && (
        <FormPanel title="Dar de Baja Ingreso" onClose={() => setSalidaOpen(false)}>
          <label style={lbl}>Foto Selfie de Salida (obligatoria) — se abre la cámara</label>
          {selfieBox(selfieSalida, () => setCamera('salida'))}
          <div style={{ height: 16 }} />
          <button onClick={confirmSalida} disabled={!selfieSalida} style={primaryBtn(C.danger, '#fff', !selfieSalida)}>Confirmar Salida</button>
        </FormPanel>
      )}

      {camera && (
        <CameraCapture facing="user" title={camera === 'ingreso' ? 'Selfie de ingreso' : 'Selfie de salida'}
          onClose={() => { if (camera === 'ingreso' && !selfie) setForm(form); setCamera(null); }}
          onCapture={url => { if (camera === 'ingreso') setSelfie(url); else setSelfieSalida(url); setCamera(null); }} />
      )}
    </div>
  );
}

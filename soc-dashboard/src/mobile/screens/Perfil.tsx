import { useMemo, useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import type { Json } from '../store';
import { initialsOf } from '../../lib/avatar';
import { ScreenHeader, field } from './M1_ui';
import type { ScreenProps } from './M1_ui';

const TIPOS_SANGRE = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function calcularEdad(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const hoy = new Date();
  let edad = hoy.getFullYear() - d.getFullYear();
  const m = hoy.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < d.getDate())) edad--;
  return edad;
}

const Row = ({ k, v, last }: { k: string; v: string; last?: boolean }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 0', borderBottom: last ? undefined : `1px solid ${C.border}` }}>
    <span style={{ fontSize: 11, color: C.soft }}>{k}</span><span style={{ fontSize: 12, fontWeight: 600, textAlign: 'right' }}>{v}</span>
  </div>
);

/** Mi Perfil: assignment info, editable personal data (tipo de sangre, nacimiento → edad) and the month's rondas KPI. */
export default function Perfil({ go }: ScreenProps) {
  const { session, boot, queue, enqueue } = useMobile();
  const user = session!.user;
  const local = [...queue].reverse().find(o => o.tipo === 'perfil');
  const datos = { tipoSangre: local?.data.tipoSangre ?? user.tipoSangre ?? '', fechaNacimiento: local?.data.fechaNacimiento ?? user.fechaNacimiento ?? '' };
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState(datos);

  const kpi = useMemo(() => {
    const mes = new Date().toLocaleDateString('es-EC', { month: '2-digit', timeZone: 'America/Guayaquil' });
    const rondas: Json[] = (boot?.rondas || []).filter(r => String(r.fecha || '').slice(3, 5) === mes);
    const localMarks = queue.filter(o => o.tipo === 'ronda').length;
    const realizadas = rondas.filter(r => r.estado === 'FINALIZADA' || r.estado === 'FUERA DE HORARIO').length + localMarks;
    const caidas = rondas.filter(r => r.estado !== 'FINALIZADA' && r.estado !== 'FUERA DE HORARIO').length;
    const total = realizadas + caidas;
    return { realizadas, caidas, pct: total ? Math.round((realizadas / total) * 100) : 0 };
  }, [boot, queue]);

  const save = () => { enqueue('perfil', 'create', form); setEdit(false); };
  const edad = datos.fechaNacimiento ? calcularEdad(datos.fechaNacimiento) : null;
  const liderZonal = boot?.unidad?.responsable || '—';

  return (
    <div>
      <ScreenHeader title="Mi Perfil" onBack={() => go('home')} />
      <div style={{ padding: '20px 16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, marginBottom: 22 }}>
          {user.foto
            ? <img src={user.foto} alt="" style={{ width: 76, height: 76, borderRadius: '50%', objectFit: 'cover' }} />
            : <div style={{ width: 76, height: 76, borderRadius: '50%', background: C.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, fontWeight: 700 }}>{initialsOf(user.nombres)}</div>}
          <div style={{ fontSize: 16, fontWeight: 700, textAlign: 'center' }}>{user.nombres}</div>
          <div style={{ fontSize: 11.5, color: C.soft }}>{user.perfil}{user.cedula ? ` · CI ${user.cedula}` : ''}</div>
        </div>
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 14, marginBottom: 16 }}>
          <Row k="Usuario" v={user.username} />
          <Row k="Cliente" v={boot?.cliente?.nombre || '—'} />
          <Row k="Unidad" v={boot?.unidad?.nominativo || '—'} />
          <Row k="Zona" v={boot?.unidad?.zona || '—'} />
          <Row k="Líder Zonal" v={liderZonal} last />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <div style={{ fontSize: 11, color: C.soft }}>Datos personales</div>
          <span role="button" onClick={() => { setForm(datos); setEdit(v => !v); }} style={{ fontSize: 11, color: C.primary, cursor: 'pointer', fontWeight: 600, padding: 4 }}>{edit ? 'Cancelar' : 'Editar'}</span>
        </div>
        {edit ? (
          <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 14, marginBottom: 16 }}>
            <label style={{ fontSize: 10.5, color: C.soft }}>Tipo de Sangre</label>
            <select value={form.tipoSangre} onChange={e => setForm({ ...form, tipoSangre: e.target.value })} style={{ ...field, background: C.bg }}>
              <option value="">Seleccionar</option>
              {TIPOS_SANGRE.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <label style={{ fontSize: 10.5, color: C.soft }}>Fecha de Nacimiento</label>
            <input type="date" value={form.fechaNacimiento} max={new Date().toISOString().slice(0, 10)} onChange={e => setForm({ ...form, fechaNacimiento: e.target.value })} style={{ ...field, background: C.bg }} />
            {form.fechaNacimiento && <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}>Edad: {calcularEdad(form.fechaNacimiento)} años</div>}
            <button onClick={save} style={{ width: '100%', padding: 10, border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>Guardar</button>
          </div>
        ) : (
          <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 14, marginBottom: 16 }}>
            <Row k="Tipo de Sangre" v={datos.tipoSangre || 'No registrado'} />
            <Row k="Fecha de Nacimiento" v={datos.fechaNacimiento ? new Date(`${datos.fechaNacimiento}T00:00:00`).toLocaleDateString('es-EC') : 'No registrada'} />
            <Row k="Edad" v={edad != null ? `${edad} años` : '—'} last />
          </div>
        )}

        <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}>KPI del mes — Rondas</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
          {[{ v: kpi.realizadas, l: 'Realizadas', c: C.primary }, { v: kpi.caidas, l: 'Caídas', c: C.danger }, { v: `${kpi.pct}%`, l: 'Cumplimiento', c: C.success }].map(k => (
            <div key={k.l} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: '12px 6px', textAlign: 'center' }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: k.c }}>{k.v}</div>
              <div style={{ fontSize: 9.5, color: C.soft, marginTop: 2 }}>{k.l}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

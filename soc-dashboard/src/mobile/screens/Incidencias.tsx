import { useMemo, useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import type { Json } from '../store';
import { Badge, Fab, FormPanel, PhotoSlots, ScreenHeader, card, empty, field, horaLocal, lbl, prioridadColor, primaryBtn } from './M1_ui';
import type { ScreenProps } from './M1_ui';

const emptyForm = { asunto: '', categoriaId: '', subcategoriaId: '', prioridad: '', departamento: '', areaId: '', comentario: '' };
const estadoColor = (e: string) => (e === 'Finalizado' ? C.success : e === 'En Revisión' ? C.primary : C.warning);

/** Incidencias del agente: catalog (categorías/subcategorías/áreas) comes from the SOC; prioridad is set by the subcategoría. */
export default function Incidencias({ go }: ScreenProps) {
  const { boot, session, pending, enqueue } = useMobile();
  const [form, setForm] = useState<typeof emptyForm | null>(null);
  const [fotos, setFotos] = useState<string[]>([]);
  const [error, setError] = useState('');
  const categorias: Json[] = boot?.catalogo.categorias || [];
  const areas: Json[] = boot?.catalogo.areas || [];

  const rows = useMemo(() => {
    const server: Json[] = (boot?.incidencias || []).filter(i => i.agente === session!.user.nombres);
    const ids = new Set(server.map(i => i._uuid));
    const local = pending('incidencia').filter(o => !ids.has(o.uuid)).map(o => ({ ...o.data, hora: horaLocal(o.at), estado: 'Activo', _uuid: o.uuid, _pending: true }));
    return [...local, ...server];
  }, [boot, pending, session]);

  const cat = categorias.find(c => String(c.id) === form?.categoriaId);
  const subs: Json[] = cat?.subcategorias || [];
  const setField = (k: keyof typeof emptyForm, v: string) => setForm(f => {
    const n = { ...f!, [k]: v };
    if (k === 'categoriaId') { n.subcategoriaId = ''; n.prioridad = ''; }
    if (k === 'subcategoriaId') n.prioridad = subs.find(s => String(s.id) === v)?.prioridad || '';
    if (k === 'comentario') n.comentario = v.slice(0, 500);
    return n;
  });

  const save = () => {
    if (!form) return;
    const sub = subs.find(s => String(s.id) === form.subcategoriaId);
    if (!form.asunto.trim() || !cat || !sub || !form.departamento) { setError('Complete asunto, categoría, subcategoría y departamento.'); return; }
    enqueue('incidencia', 'create', {
      asunto: form.asunto.trim(), categoria: cat.nombre, subcategoria: sub.nombre, prioridad: form.prioridad || sub.prioridad,
      departamento: form.departamento, area: areas.find(a => String(a.id) === form.areaId)?.nombre || '', comentario: form.comentario, fotos,
    });
    setForm(null); setFotos([]); setError('');
  };

  return (
    <div>
      <ScreenHeader title="Incidencias" onBack={() => go('home')} />
      <div style={{ padding: '14px 16px' }}>
        {rows.map((inc, i) => (
          <div key={inc._uuid || i} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{inc.asunto}</div>
                <div style={{ fontSize: 10.5, color: C.soft, marginTop: 2 }}>{inc.categoria} · {inc.subcategoria}</div>
                <div style={{ fontSize: 10.5, color: C.soft }}>{inc.departamento} · {inc.area || '—'}</div>
                <div style={{ fontSize: 10, color: C.soft, marginTop: 4 }}>{inc.fecha ? `${inc.fecha} ` : ''}{inc.hora}{inc._pending && ' · pendiente de sincronizar'}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                <Badge color={prioridadColor(inc.prioridad)}>{inc.prioridad}</Badge>
                <Badge color={estadoColor(inc.estado)}>{inc.estado}</Badge>
              </div>
            </div>
          </div>
        ))}
        {!rows.length && <div style={empty}>Sin incidencias registradas hoy.</div>}
      </div>
      <Fab label="Nueva incidencia" color={C.danger} onClick={() => { setForm({ ...emptyForm }); setFotos([]); setError(''); }} />

      {form && (
        <FormPanel title="Nueva Incidencia" onClose={() => setForm(null)}>
          <label style={lbl}>Asunto</label>
          <input value={form.asunto} onChange={e => setField('asunto', e.target.value)} style={field} />
          <label style={lbl}>Categoría</label>
          <select value={form.categoriaId} onChange={e => setField('categoriaId', e.target.value)} style={field}>
            <option value="">Seleccionar categoría</option>
            {categorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <label style={lbl}>Subcategoría</label>
          <select value={form.subcategoriaId} onChange={e => setField('subcategoriaId', e.target.value)} style={field} disabled={!cat}>
            <option value="">Seleccionar subcategoría</option>
            {subs.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
          {form.prioridad && <div style={{ marginBottom: 10 }}><span style={{ fontSize: 11, color: C.soft }}>Prioridad asignada: </span><Badge color={prioridadColor(form.prioridad)}>{form.prioridad}</Badge></div>}
          <label style={lbl}>Departamento</label>
          <select value={form.departamento} onChange={e => setField('departamento', e.target.value)} style={field}>
            <option value="">Seleccionar departamento</option>
            <option value="Administrativa">Administrativa</option>
            <option value="Operativa">Operativa</option>
          </select>
          <label style={lbl}>Área</label>
          <select value={form.areaId} onChange={e => setField('areaId', e.target.value)} style={field}>
            <option value="">Seleccionar área</option>
            {areas.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
          <label style={{ ...lbl, display: 'flex', justifyContent: 'space-between' }}><span>Comentario</span><span>{form.comentario.length}/500</span></label>
          <textarea value={form.comentario} onChange={e => setField('comentario', e.target.value)} maxLength={500} rows={4} style={{ ...field, margin: '4px 0 12px', resize: 'vertical' }} />
          <label style={lbl}>Fotografías (hasta 4) — se abre la cámara</label>
          <PhotoSlots value={fotos} onChange={setFotos} count={4} size={60} title="Foto de la incidencia" />
          {error && <div style={{ fontSize: 11, color: C.danger, marginBottom: 10 }}>{error}</div>}
          <button onClick={save} style={primaryBtn(C.danger)}>Registrar Incidencia</button>
        </FormPanel>
      )}
    </div>
  );
}

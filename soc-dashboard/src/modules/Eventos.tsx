import { useState } from 'react';
import type { CSSProperties } from 'react';
import { useApp } from '../store/AppStore';
import { useZonas } from '../store/zonas';
import { fileToDataUrl } from '../lib/files';
import { C, tint } from '../lib/theme';
import { btnPrimary, card, input } from '../components/ui';

interface Evento { titulo: string; fecha: string; hora: string; lugar: string; comentario: string; destinatarios: string[]; foto?: string }
interface EventForm { titulo: string; lugar: string; fecha: string; hora: string; comentario: string; clientesSel: string[]; zonasSel: string[]; foto?: string }

const emptyForm = (): EventForm => ({ titulo: '', lugar: '', fecha: '', hora: '', comentario: '', clientesSel: [], zonasSel: [], foto: '' });
const fieldStyle: CSSProperties = { ...input, width: '100%', margin: '4px 0 12px' };
const lbl: CSSProperties = { fontSize: 11, color: C.soft };
const optRow: CSSProperties = { padding: '6px 8px', borderRadius: 6, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 };
const dropdown: CSSProperties = { position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, padding: 6, zIndex: 10, boxShadow: '0 8px 20px rgba(0,0,0,.4)' };
const trigger: CSSProperties = { ...input, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' };

/** Multi-select dropdown with a "select all" row (clientes / zonas filters). */
function MultiFilter({ open, onToggleOpen, label, allLabel, catalog, selected, onToggle, onToggleAll }: {
  open: boolean; onToggleOpen: () => void; label: string; allLabel: string; catalog: string[]; selected: string[];
  onToggle: (v: string) => void; onToggleAll: () => void;
}) {
  const all = selected.length === catalog.length;
  return (
    <div style={{ flex: 1, position: 'relative' }}>
      <div onClick={onToggleOpen} style={trigger}><span>{label}</span><i className="ri-arrow-down-s-line" style={{ color: C.soft }} /></div>
      {open && (
        <div style={dropdown}>
          <div onClick={onToggleAll} style={{ ...optRow, borderBottom: `1px solid ${C.border}`, marginBottom: 4 }}>
            <i className={all ? 'ri-checkbox-fill' : 'ri-checkbox-blank-line'} style={{ color: C.primary }} /><span style={{ fontWeight: 600 }}>{allLabel}</span>
          </div>
          {catalog.map(opt => (
            <div key={opt} onClick={() => onToggle(opt)} style={optRow}>
              <i className={selected.includes(opt) ? 'ri-checkbox-fill' : 'ri-checkbox-blank-line'} style={{ color: C.primary }} /><span>{opt}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const fmtFecha = (iso: string) => { if (!iso) return '—'; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };

/** Feed de Impacto: published events/notices and the "Crear Evento" dialog. */
export default function Eventos() {
  const { state: s, setState } = useApp();
  const zonaCatalog = useZonas().zonas.map(z => z.nombre);
  const clienteCatalog: string[] = (s.clientes || []).map((c: { nombre: string }) => c.nombre);
  const events: Evento[] = s.events || [];
  const form: EventForm = s.eventForm || emptyForm();
  const [error, setError] = useState('');

  const setField = (field: keyof EventForm, value: unknown) => setState(st => ({ eventForm: { ...st.eventForm, [field]: value } }));
  const open = () => { setError(''); setState({ showEventModal: true, eventForm: emptyForm(), clienteFilterOpen: false, zonaFilterOpen: false }); };
  const close = () => setState({ showEventModal: false, clienteFilterOpen: false, zonaFilterOpen: false });
  const toggleItem = (field: 'clientesSel' | 'zonasSel', v: string) => setState(st => {
    const list: string[] = st.eventForm[field];
    return { eventForm: { ...st.eventForm, [field]: list.includes(v) ? list.filter(x => x !== v) : [...list, v] } };
  });
  const toggleAll = (field: 'clientesSel' | 'zonasSel', catalog: string[]) => setState(st => ({ eventForm: { ...st.eventForm, [field]: st.eventForm[field].length === catalog.length ? [] : [...catalog] } }));
  const save = () => {
    if (!form.titulo.trim()) { setError('Ingrese el título del evento.'); return; }
    const destinatarios = [...form.clientesSel, ...form.zonasSel];
    const ev: Evento = { titulo: form.titulo.trim(), fecha: fmtFecha(form.fecha), hora: form.hora || '—', lugar: form.lugar || '—', comentario: form.comentario, destinatarios: destinatarios.length ? destinatarios : ['General'], ...(form.foto ? { foto: form.foto } : {}) };
    setState(st => ({ events: [ev, ...(st.events || [])], showEventModal: false, clienteFilterOpen: false, zonaFilterOpen: false }));
  };
  const onPhoto = async (file?: File) => { if (file) { try { setField('foto', await fileToDataUrl(file)); } catch (e) { alert((e as Error).message); } } };

  const cSel = form.clientesSel, zSel = form.zonasSel;
  const clienteLabel = cSel.length === 0 ? 'Seleccionar clientes' : cSel.length === clienteCatalog.length ? 'Todos los clientes' : `${cSel.length} cliente(s)`;
  const zonaLabel = zSel.length === 0 ? 'Seleccionar zonas' : zSel.length === zonaCatalog.length ? 'Todas las zonas' : `${zSel.length} zona(s)`;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-calendar-event-fill" style={{ color: C.primary }} />Eventos y Avisos</h4>
        <button onClick={open} style={btnPrimary}><i className="ri-add-line" style={{ marginRight: 4 }} />Crear Evento</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: 16 }}>
        {events.map((ev, i) => (
          <div key={i} style={card}>
            {ev.foto && <img src={ev.foto} alt="" style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 8, marginBottom: 10 }} />}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>{ev.titulo}</span>
              <i className="ri-calendar-event-line" style={{ color: C.primary }} />
            </div>
            <div style={{ fontSize: 11, color: C.soft, marginBottom: 6 }}><i className="ri-time-line" style={{ marginRight: 4 }} />{ev.fecha} · {ev.hora}</div>
            <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}><i className="ri-map-pin-line" style={{ marginRight: 4 }} />{ev.lugar}</div>
            <p style={{ fontSize: 12, color: C.text, margin: '0 0 10px', lineHeight: 1.4 }}>{ev.comentario}</p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(ev.destinatarios || []).map(d => <span key={d} style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10, background: tint(C.primary), color: C.primary }}>{d}</span>)}
            </div>
          </div>
        ))}
      </div>

      {s.showEventModal && (
        <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 22, width: 460, maxWidth: '100%', maxHeight: '86vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h4 style={{ margin: 0, fontSize: 16 }}>Nuevo Evento / Aviso</h4>
              <i className="ri-close-line" onClick={close} style={{ cursor: 'pointer', color: C.soft, fontSize: 18 }} />
            </div>

            <label style={lbl}>Título del Evento</label>
            <input value={form.titulo} onChange={e => { setField('titulo', e.target.value); setError(''); }} style={fieldStyle} />

            <label style={lbl}>Compartir con Clientes / Zonas</label>
            <div style={{ display: 'flex', gap: 8, margin: '6px 0 12px', position: 'relative' }}>
              <MultiFilter open={!!s.clienteFilterOpen} onToggleOpen={() => setState(st => ({ clienteFilterOpen: !st.clienteFilterOpen, zonaFilterOpen: false }))}
                label={clienteLabel} allLabel="Todos los Clientes" catalog={clienteCatalog} selected={cSel}
                onToggle={v => toggleItem('clientesSel', v)} onToggleAll={() => toggleAll('clientesSel', clienteCatalog)} />
              <MultiFilter open={!!s.zonaFilterOpen} onToggleOpen={() => setState(st => ({ zonaFilterOpen: !st.zonaFilterOpen, clienteFilterOpen: false }))}
                label={zonaLabel} allLabel="Todas las Zonas" catalog={zonaCatalog} selected={zSel}
                onToggle={v => toggleItem('zonasSel', v)} onToggleAll={() => toggleAll('zonasSel', zonaCatalog)} />
            </div>

            <label style={lbl}>Lugar del Evento</label>
            <input value={form.lugar} onChange={e => setField('lugar', e.target.value)} style={fieldStyle} />

            <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              <div style={{ flex: 1 }}>
                <label style={lbl}>Fecha</label>
                <input type="date" value={form.fecha} onChange={e => setField('fecha', e.target.value)} style={{ ...input, width: '100%', marginTop: 4 }} />
              </div>
              <div style={{ flex: 1 }}>
                <label style={lbl}>Hora</label>
                <input type="time" value={form.hora} onChange={e => setField('hora', e.target.value)} style={{ ...input, width: '100%', marginTop: 4 }} />
              </div>
            </div>

            <label style={lbl}>Fotografía</label>
            <label style={{ margin: '6px 0 12px', height: 120, borderRadius: 8, overflow: 'hidden', border: `1px dashed ${C.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: C.soft, fontSize: 12, background: form.foto ? `center/cover no-repeat url("${form.foto}")` : C.card }}
              onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); onPhoto(e.dataTransfer.files?.[0]); }}>
              {!form.foto && <span><i className="ri-image-add-line" style={{ marginRight: 6 }} />Arrastra una foto del evento</span>}
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => onPhoto(e.target.files?.[0])} />
            </label>

            <label style={{ ...lbl, display: 'flex', justifyContent: 'space-between' }}><span>Comentario</span><span>{form.comentario.length}/500</span></label>
            <textarea value={form.comentario} onChange={e => setField('comentario', e.target.value.slice(0, 500))} maxLength={500} rows={4} style={{ ...input, width: '100%', margin: '4px 0 16px', resize: 'vertical' }} />

            {error && <div style={{ fontSize: 11.5, color: C.danger, marginBottom: 10 }}>{error}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={close} style={{ padding: '8px 16px', border: `1px solid ${C.border}`, borderRadius: 8, background: 'transparent', color: C.soft, fontSize: 12, cursor: 'pointer' }}>Cancelar</button>
              <button onClick={save} style={{ padding: '8px 16px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Publicar Evento</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

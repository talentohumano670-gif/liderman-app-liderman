import { useState } from 'react';
import { useApp, nextId } from '../store/AppStore';
import { C } from '../lib/theme';
import { downloadXlsx, readSheetRows } from '../lib/files';
import { QrImage } from '../components/QrModal';
import { card, input, label } from '../components/ui';

interface Colaborador {
  id: number; clienteId: number; unidadId: number; nombres: string; cedula: string; celular: string;
  area: string; cargo: string; estado: string; fechaInicio: string; fechaFin: string;
}
type Form = Omit<Colaborador, 'id' | 'clienteId' | 'unidadId'>;

const ESTADOS = ['Activo', 'Pasivo', 'De Vacaciones', 'Con Permiso'];
const ESTADO_COLORS: Record<string, string> = { Activo: '#16c98d', Pasivo: '#B9B0FF', 'De Vacaciones': '#f6b93b', 'Con Permiso': '#f1556c' };
const emptyForm = (): Form => ({ nombres: '', cedula: '', celular: '', area: '', cargo: '', estado: 'Activo', fechaInicio: '', fechaFin: '' });
const isRango = (estado: string) => estado === 'Con Permiso' || estado === 'De Vacaciones';
const FOOTER = 'Información confidencial, propiedad de Asevig Liderman Cia. Ltda.';

const thS: React.CSSProperties = { textAlign: 'left', padding: 8, color: C.soft, fontSize: 10, textTransform: 'uppercase', borderBottom: `1px solid ${C.border}` };
const tdS: React.CSSProperties = { padding: '9px 8px' };
const smallDate: React.CSSProperties = { padding: '5px 6px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, color: C.text, fontSize: 10.5 };
const modalInput: React.CSSProperties = { ...input, width: '100%', marginTop: 4 };

/** Estructura Central (Departamentos): client collaborators per unit, with QR access passes and bulk Excel import. */
export default function Departamentos() {
  const { state, setState } = useApp();
  const clientes = state.clientes || [];
  const colaboradores: Colaborador[] = state.colaboradores || [];
  const clienteSel: string = String(state.deptoClienteSel || '');
  const unidadSel: string = String(state.deptoUnidadSel || '');
  const unidades = (clientes.find((c: { id: number }) => c.id === Number(clienteSel)) || { unidades: [] }).unidades;
  const seleccionado = !!(clienteSel && unidadSel);

  const [form, setForm] = useState<Form | null>(null);
  const [qrFor, setQrFor] = useState<Colaborador | null>(null);
  const [bulk, setBulk] = useState<Colaborador[] | null>(null);
  const [importError, setImportError] = useState('');

  const rows = colaboradores.filter(c => c.clienteId === Number(clienteSel) && c.unidadId === Number(unidadSel));
  const setField = (k: keyof Form, v: string) => setForm(f => (f ? { ...f, [k]: v } : f));
  const update = (id: number, patch: Partial<Colaborador>) =>
    setState(s => ({ colaboradores: s.colaboradores.map((c: Colaborador) => (c.id === id ? { ...c, ...patch } : c)) }));

  const save = () => {
    if (!form || !form.nombres.trim() || !seleccionado) return;
    const nuevo: Colaborador = { id: nextId(colaboradores), clienteId: Number(clienteSel), unidadId: Number(unidadSel), ...form };
    setState(s => ({ colaboradores: [...s.colaboradores, nuevo] }));
    setForm(null);
    if (form.celular) setQrFor(nuevo);
  };

  const downloadTemplate = () => downloadXlsx('plantilla_colaboradores.xlsx', [{ nombres: 'Juan Pérez', cedula: '0900000000', celular: '+593 99 000 0000', area: 'Área', cargo: 'Cargo', estado: 'Activo', fechaInicio: '', fechaFin: '' }], 'Colaboradores');

  const importFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    try {
      const raw = await readSheetRows(file);
      let id = nextId(colaboradores);
      const str = (o: Record<string, unknown>, k: string) => String(o[k] ?? '').trim();
      const nuevos: Colaborador[] = raw.map(o => ({
        id: id++, clienteId: Number(clienteSel), unidadId: Number(unidadSel),
        nombres: str(o, 'nombres'), cedula: str(o, 'cedula'), celular: str(o, 'celular'), area: str(o, 'area'), cargo: str(o, 'cargo'),
        estado: ESTADOS.includes(str(o, 'estado')) ? str(o, 'estado') : 'Activo', fechaInicio: str(o, 'fechaInicio'), fechaFin: str(o, 'fechaFin'),
      })).filter(c => c.nombres);
      if (!nuevos.length) { setImportError('No se encontraron colaboradores válidos en el archivo (revise la plantilla).'); return; }
      setState(s => ({ colaboradores: [...s.colaboradores, ...nuevos] }));
      setBulk(nuevos.filter(c => c.celular));
    } catch {
      setImportError('No se pudo leer el archivo. Use la plantilla .xlsx o un .csv válido.');
    }
  };

  return (
    <div>
      <h4 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-building-2-fill" style={{ color: C.primary }} />Departamentos</h4>

      <div style={{ ...card, marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <label style={{ fontSize: 11, color: C.soft }}>Cliente</label>
            <select value={clienteSel} onChange={e => setState({ deptoClienteSel: e.target.value, deptoUnidadSel: '' })} style={modalInput}>
              <option value="">Seleccionar cliente</option>
              {clientes.map((c: { id: number; nombre: string }) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <label style={{ fontSize: 11, color: C.soft }}>Unidad</label>
            <select value={unidadSel} onChange={e => setState({ deptoUnidadSel: e.target.value })} style={modalInput}>
              <option value="">Seleccionar unidad</option>
              {unidades.map((u: { id: number; nominativo: string }) => <option key={u.id} value={u.id}>{u.nominativo}</option>)}
            </select>
          </div>
          <button onClick={() => setForm(emptyForm())} disabled={!seleccionado} style={{ padding: '9px 16px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: seleccionado ? 'pointer' : 'not-allowed', whiteSpace: 'nowrap', opacity: seleccionado ? 1 : 0.5 }}>
            <i className="ri-user-add-line" style={{ marginRight: 5 }} />Añadir Colaborador
          </button>
          {seleccionado && (
            <>
              <button onClick={downloadTemplate} style={{ padding: '9px 12px', border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg, color: C.text, fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                <i className="ri-download-2-line" style={{ marginRight: 5 }} />Plantilla Excel
              </button>
              <label style={{ padding: '9px 12px', border: `1px solid ${C.border}`, borderRadius: 8, background: C.success, color: '#04231a', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                <i className="ri-upload-2-line" style={{ marginRight: 5 }} />Carga Masiva
                <input type="file" accept=".xlsx,.xls,.csv" onChange={importFile} style={{ display: 'none' }} />
              </label>
            </>
          )}
        </div>
        {importError && <div style={{ color: C.danger, fontSize: 11.5, marginTop: 10 }}>{importError}</div>}
      </div>

      {seleccionado && (
        <div style={{ ...card, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr>{['Nombres', 'Cédula', 'Celular', 'Área', 'Cargo', 'Estado / Acceso QR', 'QR'].map(h => <th key={h} style={thS}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(c => {
                const permitido = c.estado === 'Activo';
                const rango = isRango(c.estado);
                return (
                  <tr key={c.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                    <td style={tdS}>{c.nombres}</td>
                    <td style={tdS}>{c.cedula}</td>
                    <td style={tdS}>{c.celular}</td>
                    <td style={tdS}>{c.area}</td>
                    <td style={tdS}>{c.cargo}</td>
                    <td style={tdS}>
                      <select value={c.estado} onChange={e => update(c.id, { estado: e.target.value })} style={{ padding: '5px 8px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, color: ESTADO_COLORS[c.estado] || C.text, fontSize: 11.5, fontWeight: 600 }}>
                        {ESTADOS.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                      {rango && (
                        <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                          <input type="date" value={c.fechaInicio} onChange={e => update(c.id, { fechaInicio: e.target.value })} style={smallDate} />
                          <input type="date" value={c.fechaFin} onChange={e => update(c.id, { fechaFin: e.target.value })} style={smallDate} />
                        </div>
                      )}
                      <div style={{ fontSize: 10, marginTop: 4, color: permitido ? C.success : C.danger }}>
                        <i className={permitido ? 'ri-checkbox-circle-fill' : 'ri-close-circle-fill'} style={{ marginRight: 3 }} />
                        {permitido ? 'Ingreso permitido' : rango && c.fechaFin ? `QR inhabilitado hasta ${c.fechaFin}` : 'Ingreso denegado'}
                      </div>
                    </td>
                    <td style={tdS}><i className="ri-qr-code-line" onClick={() => setQrFor(c)} style={{ cursor: 'pointer', color: C.primary, fontSize: 16 }} /></td>
                  </tr>
                );
              })}
              {!rows.length && <tr><td colSpan={7} style={{ padding: 14, color: C.soft, textAlign: 'center' }}>Sin colaboradores registrados en esta unidad.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <Overlay onClose={() => setForm(null)}>
          <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 22, width: 420, maxWidth: '100%', maxHeight: '88vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h4 style={{ margin: 0, fontSize: 16 }}>Nuevo Colaborador</h4>
              <i className="ri-close-line" onClick={() => setForm(null)} style={{ cursor: 'pointer', color: C.soft, fontSize: 18 }} />
            </div>
            <label style={{ ...label, marginBottom: 0 }}>Nombres Completos</label>
            <input value={form.nombres} onChange={e => setField('nombres', e.target.value)} style={{ ...modalInput, margin: '4px 0 12px' }} />
            <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              <div style={{ flex: 1 }}><label style={{ fontSize: 11, color: C.soft }}>Cédula</label><input value={form.cedula} onChange={e => setField('cedula', e.target.value)} style={modalInput} /></div>
              <div style={{ flex: 1 }}><label style={{ fontSize: 11, color: C.soft }}>Celular</label><input value={form.celular} onChange={e => setField('celular', e.target.value)} placeholder="+593 9..." style={modalInput} /></div>
            </div>
            <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              <div style={{ flex: 1 }}><label style={{ fontSize: 11, color: C.soft }}>Área</label><input value={form.area} onChange={e => setField('area', e.target.value)} style={modalInput} /></div>
              <div style={{ flex: 1 }}><label style={{ fontSize: 11, color: C.soft }}>Cargo</label><input value={form.cargo} onChange={e => setField('cargo', e.target.value)} style={modalInput} /></div>
            </div>
            <label style={{ ...label, marginBottom: 0 }}>Estado</label>
            <select value={form.estado} onChange={e => setField('estado', e.target.value)} style={{ ...modalInput, margin: '4px 0 12px' }}>
              {ESTADOS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            {isRango(form.estado) && (
              <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                <div style={{ flex: 1 }}><label style={{ fontSize: 11, color: C.soft }}>Fecha Inicio</label><input type="date" value={form.fechaInicio} onChange={e => setField('fechaInicio', e.target.value)} style={modalInput} /></div>
                <div style={{ flex: 1 }}><label style={{ fontSize: 11, color: C.soft }}>Fecha Fin (inhabilita el QR)</label><input type="date" value={form.fechaFin} onChange={e => setField('fechaFin', e.target.value)} style={modalInput} /></div>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button onClick={() => setForm(null)} style={{ padding: '8px 16px', border: `1px solid ${C.border}`, borderRadius: 8, background: 'transparent', color: C.soft, fontSize: 12, cursor: 'pointer' }}>Cancelar</button>
              <button onClick={save} style={{ padding: '8px 16px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Guardar y Generar QR</button>
            </div>
          </div>
        </Overlay>
      )}

      {qrFor && (
        <Overlay onClose={() => setQrFor(null)}>
          <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 22, width: 300, maxWidth: '100%', textAlign: 'center', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h4 style={{ margin: 0, fontSize: 14 }}>QR de Ingreso/Salida</h4>
              <i className="ri-close-line" onClick={() => setQrFor(null)} style={{ cursor: 'pointer', color: C.soft, fontSize: 18 }} />
            </div>
            <div style={{ background: '#fff', borderRadius: 8, padding: 14, display: 'inline-block' }}><QrImage data={`COLAB:${qrFor.id}:${qrFor.nombres}`} size={170} /></div>
            <div style={{ marginTop: 12, fontSize: 13, fontWeight: 700 }}>{qrFor.nombres}</div>
            {qrFor.celular && <div style={{ fontSize: 11, color: C.success, marginTop: 6 }}><i className="ri-checkbox-circle-fill" style={{ marginRight: 4 }} />QR enviado al celular {qrFor.celular}</div>}
            <div style={{ fontSize: 10, color: C.soft, marginTop: 4 }}>El colaborador podrá marcar ingreso/salida escaneando este código.</div>
            <div style={{ fontSize: 9.5, color: C.soft, marginTop: 10, borderTop: `1px solid ${C.border}`, paddingTop: 8 }}>{FOOTER}</div>
          </div>
        </Overlay>
      )}

      {bulk && (
        <Overlay onClose={() => setBulk(null)}>
          <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 22, width: 380, maxWidth: '100%', maxHeight: '80vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h4 style={{ margin: 0, fontSize: 14 }}>Carga masiva completada</h4>
              <i className="ri-close-line" onClick={() => setBulk(null)} style={{ cursor: 'pointer', color: C.soft, fontSize: 18 }} />
            </div>
            <p style={{ fontSize: 11.5, color: C.soft, margin: '0 0 12px' }}>Se generó y envió un QR de ingreso/salida a cada celular registrado:</p>
            {bulk.map(b => (
              <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: C.card, borderRadius: 8, marginBottom: 6 }}>
                <div><div style={{ fontSize: 12, fontWeight: 600 }}>{b.nombres}</div><div style={{ fontSize: 10.5, color: C.soft }}>{b.celular}</div></div>
                <i className="ri-checkbox-circle-fill" style={{ color: C.success, fontSize: 16 }} />
              </div>
            ))}
            {!bulk.length && <div style={{ fontSize: 11.5, color: C.soft }}>Ningún colaborador importado tenía celular registrado.</div>}
          </div>
        </Overlay>
      )}
    </div>
  );
}

function Overlay({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ display: 'contents' }}>{children}</div>
    </div>
  );
}

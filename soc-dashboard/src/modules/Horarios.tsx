import { useState } from 'react';
import { useApp } from '../store/AppStore';
import { C, tint } from '../lib/theme';
import { codeColor } from '../lib/constants';
import { useZonas } from '../store/zonas';
import { readSheetMatrix } from '../lib/files';
import { card, input, label } from '../components/ui';
import { parseHorarioMatrix } from './D_horarioParser';
import type { HorarioBlock } from './D_horarioParser';

interface HorarioZona { zona: string; responsable: string; fileName: string; blocks: HorarioBlock[] }

/** Horarios: upload per-zone shift schedules (.xlsx) and browse them by zone and unit. */
export default function Horarios() {
  const { state, setState } = useApp();
  const zonas: HorarioZona[] = state.horarioZonas || [];
  const activeZona: string | null = state.horarioActiveZona;
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [zonaInput, setZonaInput] = useState('');
  const [responsable, setResponsable] = useState('');
  const { zonas: zonasDef, byName } = useZonas();
  const regiones = [...new Set(zonasDef.map(z => z.region))];
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setPendingFile(f); setZonaInput(''); setError('');
  };
  const closeModal = () => { setPendingFile(null); setError(''); };

  const confirm = async () => {
    if (!zonaInput.trim() || !pendingFile) return;
    setError(''); setBusy(true);
    try {
      const blocks = parseHorarioMatrix(await readSheetMatrix(pendingFile));
      if (!blocks.length) { setError('No se encontraron bloques de unidades reconocibles en el archivo.'); return; }
      const entry: HorarioZona = { zona: zonaInput.trim(), responsable: responsable.trim() || '—', fileName: pendingFile.name, blocks };
      setState(st => ({ horarioZonas: [...(st.horarioZonas || []).filter((z: HorarioZona) => z.zona !== entry.zona), entry], horarioActiveZona: null }));
      setPendingFile(null); setResponsable('');
    } catch {
      setError('No se pudo leer el archivo. Verifique que sea un .xlsx válido.');
    } finally { setBusy(false); }
  };

  const active = zonas.find(z => z.zona === activeZona);
  const blocks = active ? active.blocks : [];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-time-line" style={{ color: C.primary }} />Horarios</h4>
        <label style={{ padding: '9px 12px', border: `1px solid ${C.border}`, borderRadius: 8, background: C.success, color: '#04231a', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
          <i className="ri-upload-2-line" style={{ marginRight: 5 }} />Subir Horario (.xlsx)
          <input type="file" accept=".xlsx,.xls" onChange={onFile} style={{ display: 'none' }} />
        </label>
      </div>
      <p style={{ margin: '0 0 16px', fontSize: 12, color: C.soft }}>Sube el archivo de horarios detallado tal como lo genera el sistema de turnos. Cada carga corresponde a una sola zona.</p>

      {!activeZona && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 14 }}>
          {zonas.map(z => (
            <div key={z.zona} onClick={() => setState({ horarioActiveZona: z.zona })} style={{ ...card, cursor: 'pointer' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 8, background: tint(C.primary), display: 'flex', alignItems: 'center', justifyContent: 'center' }}><i className="ri-time-line" style={{ fontSize: 18, color: C.primary }} /></div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{z.zona}</div>
                  <div style={{ fontSize: 10.5, color: C.soft }}>{z.blocks.length} unidad(es)</div>
                </div>
              </div>
              <div style={{ fontSize: 11, color: C.soft }}><i className="ri-user-line" style={{ marginRight: 4 }} />Responsable: {z.responsable}</div>
              <div style={{ fontSize: 10, color: C.dim, marginTop: 4 }}>{z.fileName}</div>
            </div>
          ))}
        </div>
      )}

      {activeZona && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <i className="ri-arrow-left-line" onClick={() => setState({ horarioActiveZona: null })} style={{ cursor: 'pointer', fontSize: 18, color: C.soft }} />
          <div style={{ fontSize: 14, fontWeight: 700 }}>{activeZona} <span style={{ fontSize: 11, color: C.soft, fontWeight: 400 }}>— Responsable: {active?.responsable || ''}</span></div>
        </div>
      )}

      {blocks.map((b, bi) => (
        <div key={bi} style={{ ...card, marginBottom: 16, overflowX: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: '4px 20px', fontSize: 12, marginBottom: 12 }}>
            <div><span style={{ color: C.soft }}>Cliente:</span> <strong>{b.cliente}</strong></div>
            <div><span style={{ color: C.soft }}>Nominativo:</span> <strong>{b.nominativo}</strong></div>
            <div><span style={{ color: C.soft }}>Provincia:</span> {b.provincia}</div>
            <div><span style={{ color: C.soft }}>Ciudad:</span> {b.ciudad}</div>
            <div><span style={{ color: C.soft }}>Zona:</span> {b.zona}</div>
            <div><span style={{ color: C.soft }}>Servicio:</span> {b.servicio}</div>
          </div>
          <table style={{ borderCollapse: 'collapse', fontSize: 11, whiteSpace: 'nowrap' }}>
            <thead>
              <tr>
                <th style={{ position: 'sticky', left: 0, background: C.card, textAlign: 'left', padding: '4px 8px', color: C.soft, borderBottom: `1px solid ${C.border}` }}>Colaborador</th>
                {b.dayHeaders.map((d, i) => <th key={i} style={{ textAlign: 'center', padding: '4px 5px', color: C.soft, fontSize: 9.5, borderBottom: `1px solid ${C.border}` }}>{d.dayName}<br />{d.dayNum}</th>)}
              </tr>
            </thead>
            <tbody>
              {b.employees.map((emp, ei) => (
                <tr key={ei} style={{ borderBottom: `1px solid ${C.border}` }}>
                  <td style={{ position: 'sticky', left: 0, background: C.card, padding: '4px 8px', fontWeight: 600 }}>{emp.nombre}</td>
                  {emp.codes.map((code, ci) => (
                    <td key={ci} style={{ textAlign: 'center', padding: 3 }}>
                      <span style={{ display: 'inline-block', minWidth: 16, padding: '1px 3px', borderRadius: 3, fontSize: 9.5, fontWeight: 700, background: code ? `${codeColor(code)}33` : 'transparent', color: code ? codeColor(code) : C.dim }}>{code}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {zonas.length === 0 && <div style={{ textAlign: 'center', padding: '40px 10px', color: C.dim, fontSize: 12 }}>Aún no se ha subido ningún horario.</div>}

      {pendingFile && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
          <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 22, width: 340, maxWidth: '100%', boxSizing: 'border-box' }}>
            <h4 style={{ margin: '0 0 14px', fontSize: 15 }}>¿A qué zona pertenece este horario?</h4>
            <select value={zonaInput} onChange={e => { setZonaInput(e.target.value); setResponsable(byName(e.target.value)?.responsable || ''); }} style={{ ...input, width: '100%', padding: '9px 10px', fontSize: 12.5, marginBottom: 12 }}>
              <option value="">Seleccionar zona</option>
              {regiones.map(r => (
                <optgroup key={r} label={r}>{zonasDef.filter(z => z.region === r).map(z => <option key={z.nombre} value={z.nombre}>{z.nombre}</option>)}</optgroup>
              ))}
            </select>
            <label style={{ ...label, marginBottom: 0 }}>Responsable de la Zona</label>
            <input value={responsable} onChange={e => setResponsable(e.target.value)} placeholder="Se completa con el responsable de la zona" style={{ ...input, width: '100%', margin: '4px 0 14px', padding: '9px 10px', fontSize: 12.5 }} />
            {error && <div style={{ color: C.danger, fontSize: 11.5, marginBottom: 12 }}>{error}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={closeModal} style={{ padding: '8px 16px', border: `1px solid ${C.border}`, borderRadius: 8, background: 'transparent', color: C.soft, fontSize: 12, cursor: 'pointer' }}>Cancelar</button>
              <button onClick={confirm} disabled={busy || !zonaInput} style={{ padding: '8px 16px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', opacity: busy || !zonaInput ? 0.6 : 1 }}>{busy ? 'Cargando…' : 'Cargar Horario'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

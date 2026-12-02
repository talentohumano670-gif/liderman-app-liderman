import { asset, absAsset } from '../lib/asset';
import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from '../store/AppStore';
import { C, tint } from '../lib/theme';
import { printRecordPdf } from '../lib/files';
import { card, input } from '../components/ui';
import { buildBitacoras, filterRecords } from './D_bitacoras';
import type { BitacoraDef, Col, Rec } from './D_bitacoras';

const USUARIO = 'FLORES MURILLO HARRY WLADIMIR';
const emptyFiltro = { fechaInicio: '', fechaFin: '', clienteId: '', unidadId: '', todasSucursales: true, consultado: false };
const iconBtn = (bg: string, color: string): React.CSSProperties => ({ width: 38, height: 38, border: 'none', borderRadius: 8, background: bg, color, fontSize: 15, cursor: 'pointer', flexShrink: 0 });
const cellText = (v: unknown) => (v === undefined || v === null || v === '' ? '—' : String(v));
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Biblioteca Digital: report library for every bitácora, with filters, print/PDF, Excel and per-record PDF. */
export default function Biblioteca() {
  const { state, setState } = useApp();
  const filtro = { ...emptyFiltro, ...(state.biblioFiltro || {}) };
  const openKey: string | null = state.bibliotecaOpenKey;
  const [printedAt, setPrintedAt] = useState('');
  const defs = useMemo(() => buildBitacoras(state), [state]);
  const active = openKey ? defs.find(d => d.key === openKey) || null : null;

  const clientes = state.clientes || [];
  const clienteSel = clientes.find((c: { id: number }) => c.id === Number(filtro.clienteId));
  const unidadSel = clienteSel?.unidades.find((u: { id: number }) => u.id === Number(filtro.unidadId));
  const meta = {
    cliente: clienteSel ? clienteSel.nombre : 'TODOS LOS CLIENTES',
    unidad: filtro.todasSucursales ? 'TODAS LAS SUCURSALES' : unidadSel ? String(unidadSel.nominativo).toUpperCase() : '—',
    fechaInicio: filtro.fechaInicio || '—',
    fechaFin: filtro.fechaFin || '—',
  };
  const rows: Rec[] = active ? filterRecords(active.data, {
    fechaInicio: filtro.fechaInicio, fechaFin: filtro.fechaFin,
    clienteNombre: clienteSel?.nombre || '', unidadNombre: !filtro.todasSucursales && unidadSel ? unidadSel.nominativo : '',
  }) : [];

  const open = (key: string) => setState({ bibliotecaOpenKey: key, biblioFiltro: { ...emptyFiltro } });
  const setF = (patch: Partial<typeof emptyFiltro>) => setState(s => ({ biblioFiltro: { ...emptyFiltro, ...s.biblioFiltro, ...patch } }));
  const consultar = () => { setPrintedAt(new Date().toLocaleString('es-EC')); setF({ consultado: true }); };

  const metaPairs = (d: BitacoraDef): [string, string][] => [
    ['Nombre del reporte', d.titulo], ['Fecha de impresión', new Date().toLocaleString('es-EC')], ['Cliente', meta.cliente], ['Sucursal', meta.unidad],
    ['Periodo (inicio)', meta.fechaInicio], ['Periodo (fin)', meta.fechaFin], ['Usuario', USUARIO], ['Cantidad de registros', String(rows.length)],
  ];

  /** Printable report (also used for "PDF": the browser's print dialog saves as PDF). Photos are embedded. */
  const printReport = (d: BitacoraDef) => {
    const w = window.open('', '_blank');
    if (!w) return;
    const metaHtml = metaPairs(d).map(([k, v]) => `<div><span style="color:#666;">${esc(k)}:</span> <strong>${esc(v)}</strong></div>`).join('');
    const head = d.columns.map(([h]) => `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #3C2C85;font-size:10px;">${esc(h)}</th>`).join('');
    const body = rows.map(r => `<tr>${d.columns.map(([, k]) => k === 'foto'
      ? `<td style="padding:4px 8px;border-bottom:1px solid #ddd;"><img src="${esc(r[k])}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;"/></td>`
      : `<td style="padding:6px 8px;border-bottom:1px solid #ddd;font-size:10.5px;">${esc(cellText(r[k]))}</td>`).join('')}</tr>`).join('');
    w.document.write(`<html><head><title>${esc(d.titulo)}</title></head><body style="font-family:sans-serif;padding:32px;"><img src="${absAsset('/uploads/liderman_sin_fondo.png')}" style="height:40px;float:right;"/><h2 style="margin:0 0 8px;">${esc(d.titulo)}</h2><div style="font-size:12px;margin-bottom:16px;line-height:1.6;">${metaHtml}</div><table style="width:100%;border-collapse:collapse;"><thead><tr>${head}</tr></thead><tbody>${body || '<tr><td>Sin registros</td></tr>'}</tbody></table><p style="font-size:10px;color:#888;margin-top:24px;">Información confidencial, propiedad de Asevig Liderman Cia. Ltda.</p></body></html>`);
    w.document.close();
    w.onload = () => w.print();
  };

  /** Full-detail Excel: report header block, then the table. Photo cells carry the image reference. */
  const exportExcel = (d: BitacoraDef) => {
    const aoa: unknown[][] = [...metaPairs(d), [], d.columns.map(([h]) => h), ...rows.map(r => d.columns.map(([, k]) => (k === 'foto' ? (String(r[k] || '').startsWith('data:') ? 'Foto adjunta (ver PDF)' : r[k] || '') : r[k] ?? '')))];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = d.columns.map(([h]) => ({ wch: Math.max(12, h.length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, d.titulo.replace(/[\\/?*[\]:]/g, '').slice(0, 31));
    XLSX.writeFile(wb, `${d.key}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const viewRecord = (d: BitacoraDef, r: Rec) => {
    const cols = d.columns.filter(([, k]) => k !== 'foto');
    printRecordPdf(d.titulo, cols.map(([h]) => h), cols.map(([, k]) => cellText(r[k])), typeof r.foto === 'string' ? r.foto : undefined);
  };

  if (!active) {
    return (
      <div>
        <h4 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-archive-drawer-fill" style={{ color: C.warning }} />Biblioteca Digital</h4>
        <p style={{ margin: '0 0 18px', fontSize: 12, color: C.soft }}>Seleccione una bitácora para ver su panel detallado.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(250px,1fr))', gap: 16 }}>
          {defs.map(b => (
            <div key={b.key} onClick={() => open(b.key)} style={{ ...card, cursor: 'pointer' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 8, background: tint(b.color), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><i className={b.icon} style={{ fontSize: 18, color: b.color }} /></div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{b.titulo}</div>
                  <div style={{ fontSize: 10.5, color: C.soft }}>{b.data.length} registros</div>
                </div>
              </div>
              <p style={{ fontSize: 11, color: C.soft, margin: 0, lineHeight: 1.4 }}>{b.desc}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const columns: Col[] = active.columns;
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <i className="ri-arrow-left-line" onClick={() => setState({ bibliotecaOpenKey: null })} style={{ cursor: 'pointer', fontSize: 18, color: C.soft }} />
        <div style={{ width: 34, height: 34, borderRadius: 8, background: tint(active.color), display: 'flex', alignItems: 'center', justifyContent: 'center' }}><i className={active.icon} style={{ fontSize: 16, color: active.color }} /></div>
        <h4 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{active.titulo}</h4>
      </div>

      <div style={{ ...card, marginBottom: 16 }}>
        <div style={{ fontSize: 12, color: C.soft, marginBottom: 12 }}>Seleccione los parámetros de reporte:</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 12 }}>
          <input type="date" aria-label="Fecha inicio" value={filtro.fechaInicio} onChange={e => setF({ fechaInicio: e.target.value })} style={input} />
          <input type="date" aria-label="Fecha fin" value={filtro.fechaFin} onChange={e => setF({ fechaFin: e.target.value })} style={input} />
          <select value={filtro.clienteId} onChange={e => setF({ clienteId: e.target.value, unidadId: '' })} style={{ ...input, flex: 1, minWidth: 200 }}>
            <option value="">Todos los clientes</option>
            {clientes.map((c: { id: number; nombre: string }) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <button onClick={consultar} style={{ padding: '9px 16px', border: 'none', borderRadius: 8, background: C.success, color: '#04231a', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}><i className="ri-bar-chart-2-line" style={{ marginRight: 5 }} />Consultar</button>
          <button onClick={() => printReport(active)} title="Imprimir" style={iconBtn(C.primary, '#fff')}><i className="ri-printer-line" /></button>
          <button onClick={() => printReport(active)} title="PDF" style={iconBtn(C.primary, '#fff')}><i className="ri-file-pdf-2-line" /></button>
          <button onClick={() => exportExcel(active)} title="Excel" style={iconBtn(C.success, '#04231a')}><i className="ri-file-excel-2-line" /></button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <select value={filtro.unidadId} onChange={e => setF({ unidadId: e.target.value })} disabled={filtro.todasSucursales} style={{ ...input, minWidth: 200, opacity: filtro.todasSucursales ? 0.6 : 1 }}>
            <option value="">Seleccione una sucursal</option>
            {(clienteSel?.unidades || []).map((u: { id: number; nominativo: string }) => <option key={u.id} value={u.id}>{u.nominativo}</option>)}
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.text, cursor: 'pointer' }}>
            <input type="checkbox" checked={filtro.todasSucursales} onChange={() => setF({ todasSucursales: !filtro.todasSucursales, unidadId: filtro.todasSucursales ? filtro.unidadId : '' })} />Todas las sucursales
          </label>
        </div>
      </div>

      {filtro.consultado && (
        <div style={{ ...card, padding: 20, overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Detalle de reporte:</div>
              <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', rowGap: 4, fontSize: 12 }}>
                <div style={{ color: C.soft }}>Nombre del reporte:</div><div style={{ color: C.primary }}>{active.titulo}</div>
                <div style={{ color: C.soft }}>Fecha de impresión:</div><div style={{ color: C.primary }}>{printedAt || '—'}</div>
                <div style={{ color: C.soft }}>Periodo (inicio):</div><div style={{ color: C.primary }}>{meta.fechaInicio}</div>
                <div style={{ color: C.soft }}>Periodo (fin):</div><div style={{ color: C.primary }}>{meta.fechaFin}</div>
                <div style={{ color: C.soft }}>Usuario:</div><div><span style={{ background: '#5fc9ec', color: C.bg, padding: '2px 8px', borderRadius: 5, fontWeight: 700, fontSize: 10.5 }}>{USUARIO}</span></div>
              </div>
            </div>
            <img src={asset('/uploads/liderman_sin_fondo.png')} alt="Liderman" style={{ height: 38 }} />
          </div>
          <div style={{ fontSize: 12, color: C.soft, marginBottom: 12 }}>Cantidad de registros: {rows.length}</div>

          {rows.length > 0 ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr>
                  {columns.map(([h]) => <th key={h} style={{ textAlign: 'left', padding: 8, color: C.soft, fontSize: 10, textTransform: 'uppercase', borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap' }}>{h}</th>)}
                  <th style={{ textAlign: 'left', padding: 8, color: C.soft, fontSize: 10, textTransform: 'uppercase', borderBottom: `1px solid ${C.border}` }}>Ver</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} style={{ borderBottom: `1px solid ${C.border}` }}>
                    {columns.map(([, k]) => (
                      <td key={k} style={{ padding: 8 }}>
                        {k === 'foto'
                          ? <img src={String(r[k] || '')} alt="" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
                          : cellText(r[k])}
                      </td>
                    ))}
                    <td style={{ padding: 8 }}><i className="ri-eye-line" onClick={() => viewRecord(active, r)} title="Ver PDF individual" style={{ cursor: 'pointer', color: C.primary, fontSize: 15 }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div style={{ padding: 30, textAlign: 'center', color: C.soft, fontSize: 12.5 }}>
              <i className="ri-file-info-line" style={{ fontSize: 28, display: 'block', marginBottom: 8 }} />
              Sin registros para los parámetros seleccionados.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

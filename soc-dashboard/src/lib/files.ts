import { absAsset } from './asset';
import * as XLSX from 'xlsx';

/** Trigger a browser download for a Blob or data URL. */
export function downloadBlob(data: Blob | string, filename: string) {
  const url = typeof data === 'string' ? data : URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** CSV export with UTF-8 BOM so Excel opens accents correctly (prototype's downloadCsv). */
export function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.join(','), ...rows.map(r => headers.map(h => esc(r[h])).join(','))].join('\n');
  downloadBlob(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

/** Real .xlsx export of a list of row objects. */
export function downloadXlsx(filename: string, rows: Record<string, unknown>[], sheetName = 'Reporte') {
  if (!rows.length) return;
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

/** Read the first sheet of an .xlsx/.xls/.csv file into row objects. */
export async function readSheetRows(file: File): Promise<Record<string, unknown>[]> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { defval: '' });
}

/** Read the first sheet as a raw 2-D matrix (for layout-sensitive files like schedules). */
export async function readSheetMatrix(file: File): Promise<unknown[][]> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
}

const escHtml = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Open a printable single-record report (prototype's viewRecordPdf); the user saves it as PDF. */
export function printRecordPdf(titulo: string, columns: string[], values: unknown[], photo?: string) {
  const w = window.open('', '_blank');
  if (!w) return;
  const rows = columns.map((c, i) => `<tr><td style="padding:6px 10px;color:#666;">${escHtml(c)}</td><td style="padding:6px 10px;font-weight:600;">${escHtml(values[i])}</td></tr>`).join('');
  const img = photo ? `<img src="${escHtml(photo)}" style="width:120px;height:120px;object-fit:cover;border-radius:8px;margin:10px 0;"/>` : '';
  w.document.write(`<html><head><title>${escHtml(titulo)}</title></head><body style="font-family:sans-serif;padding:40px;"><img src="${absAsset('/uploads/liderman_sin_fondo.png')}" style="height:40px;float:right;"/><h2>${escHtml(titulo)}</h2><p>App Liderman "Ecosistema de Información" — ${new Date().toLocaleString('es-EC')}</p>${img}<table>${rows}</table></body></html>`);
  w.document.close();
  w.onload = () => w.print();
}

/** Printable full-table report (header block + table) for "Imprimir" / "PDF" buttons. */
export function printTablePdf(opts: { titulo: string; meta?: [string, string][]; columns: string[]; rows: unknown[][] }) {
  const w = window.open('', '_blank');
  if (!w) return;
  const meta = (opts.meta || []).map(([k, v]) => `<div><span style="color:#666;">${escHtml(k)}:</span> <strong>${escHtml(v)}</strong></div>`).join('');
  const head = opts.columns.map(c => `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #3C2C85;font-size:11px;">${escHtml(c)}</th>`).join('');
  const body = opts.rows.map(r => `<tr>${r.map(v => `<td style="padding:6px 8px;border-bottom:1px solid #ddd;font-size:11px;">${escHtml(v)}</td>`).join('')}</tr>`).join('');
  w.document.write(`<html><head><title>${escHtml(opts.titulo)}</title></head><body style="font-family:sans-serif;padding:32px;"><img src="${absAsset('/uploads/liderman_sin_fondo.png')}" style="height:40px;float:right;"/><h2 style="margin:0 0 8px;">${escHtml(opts.titulo)}</h2><div style="font-size:12px;margin-bottom:16px;line-height:1.6;">${meta}</div><table style="width:100%;border-collapse:collapse;"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table><p style="font-size:10px;color:#888;margin-top:24px;">Información confidencial, propiedad de Asevig Liderman Cia. Ltda.</p></body></html>`);
  w.document.close();
  w.onload = () => w.print();
}

/** Read a File as a data URL (logos, photos). */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
}

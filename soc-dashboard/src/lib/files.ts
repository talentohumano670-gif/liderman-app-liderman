import { absAsset } from './asset';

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

// Excel via ExcelJS (maintained, no known vulnerabilities), loaded on demand so it does not weigh on startup.
const loadExcel = async () => (await import('exceljs')).default;
const IMG = /^data:image\/(png|jpe?g|gif);base64,/i;
const cellString = (v: unknown): string => {
  if (v == null) return '';
  if (v instanceof Date) return v.toLocaleDateString('es-EC');
  if (typeof v === 'object') {
    const o = v as { text?: unknown; result?: unknown; richText?: { text: string }[]; hyperlink?: string };
    if (o.richText) return o.richText.map(r => r.text).join('');
    if (o.text != null) return String(o.text);
    if (o.result != null) return String(o.result);
    if (o.hyperlink) return String(o.hyperlink);
  }
  return String(v);
};

/**
 * Write an .xlsx from a 2-D array. Cells holding a data:image URL are embedded as pictures
 * (e.g. Asistencia selfies). `headerRow` (1-based) is styled as the table header.
 */
export async function downloadAoa(filename: string, aoa: unknown[][], opts: { sheetName?: string; headerRow?: number; widths?: number[] } = {}) {
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'App Liderman';
  const ws = wb.addWorksheet((opts.sheetName || 'Reporte').replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Reporte');
  aoa.forEach((row, r) => {
    const values = row.map(v => (typeof v === 'string' && IMG.test(v) ? '' : (v as string | number | null) ?? ''));
    const xr = ws.addRow(values);
    row.forEach((v, c) => {
      if (typeof v !== 'string' || !IMG.test(v)) return;
      const ext = (v.match(IMG)![1].toLowerCase().replace('jpg', 'jpeg')) as 'png' | 'jpeg' | 'gif';
      const id = wb.addImage({ base64: v, extension: ext });
      ws.addImage(id, { tl: { col: c + 0.1, row: r + 0.1 }, ext: { width: 56, height: 56 } });
      xr.height = 46;
    });
    if (opts.headerRow === r + 1) xr.eachCell(cell => { cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3C2C85' } }; });
  });
  const widths = opts.widths || (aoa[(opts.headerRow || 1) - 1] || []).map(h => Math.max(12, String(h ?? '').length + 2));
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

/** Real .xlsx export of a list of row objects. */
export async function downloadXlsx(filename: string, rows: Record<string, unknown>[], sheetName = 'Reporte') {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  await downloadAoa(filename, [headers, ...rows.map(r => headers.map(h => r[h] ?? ''))], { sheetName, headerRow: 1 });
}

/** Minimal RFC 4180 CSV parser (quotes, commas/semicolons, CRLF). */
function parseCsv(text: string): string[][] {
  const sep = (text.split(/\r?\n/)[0].match(/;/g) || []).length > (text.split(/\r?\n/)[0].match(/,/g) || []).length ? ';' : ',';
  const out: string[][] = []; let row: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); out.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); out.push(row); }
  return out.filter(r => r.some(c => c.trim()));
}

/** Read the first sheet as a 2-D matrix of display text (merged cells: value only in the top-left cell). */
export async function readSheetMatrix(file: File): Promise<string[][]> {
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') return parseCsv((await file.text()).replace(/^\ufeff/, ''));
  if (/\.xls$/i.test(file.name)) throw new Error('Formato .xls antiguo no admitido: guarde el archivo como .xlsx');
  if (file.size > 15 * 1024 * 1024) throw new Error('El archivo supera 15 MB');
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const out: string[][] = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const vals: string[] = [];
    for (let c = 1; c <= ws.columnCount; c++) {
      const cell = row.getCell(c);
      const slave = cell.isMerged && cell.master && cell.master.address !== cell.address;
      vals.push(slave ? '' : (cell.text ?? cellString(cell.value)));
    }
    out.push(vals);
  }
  while (out.length && out[out.length - 1].every(v => !v)) out.pop();
  return out;
}

/** Read the first sheet into row objects keyed by the header row (empty cells → ''). */
export async function readSheetRows(file: File): Promise<Record<string, unknown>[]> {
  const m = await readSheetMatrix(file);
  if (!m.length) return [];
  const headers = m[0].map((h, i) => (String(h).trim() || `Columna ${i + 1}`));
  return m.slice(1).filter(r => r.some(v => String(v).trim())).map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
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

/**
 * Read an image file as a compressed JPEG data URL (max 800 px). Re-encoding through a canvas also
 * strips any hidden content or metadata (EXIF/GPS) from the original file.
 */
export function fileToDataUrl(file: File, maxSide = 800): Promise<string> {
  return new Promise((res, rej) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { rej(new Error('Formato no permitido: use JPG, PNG o WebP')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); // transparent PNG logos on white
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      res(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('El archivo no es una imagen válida')); };
    img.src = url;
  });
}

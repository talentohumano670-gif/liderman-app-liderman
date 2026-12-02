/**
 * Parser for the "HORARIO DETALLADO DE UNIDADES" Excel export (one zone per file).
 * Each unit block starts with a "Cliente:" row, followed by Provincia / Zona / Nominativo (+ Ciudad) /
 * Servicio rows, a day-name row, a day-number row and one row per collaborator (col B = name,
 * col E onward = shift code per day).
 */

export interface HorarioDay { dayName: string; dayNum: string }
export interface HorarioEmployee { nombre: string; codes: string[] }
export interface HorarioBlock {
  cliente: string; provincia: string; zona: string; ciudad: string; nominativo: string; servicio: string;
  dayHeaders: HorarioDay[]; employees: HorarioEmployee[];
}

const cell = (row: unknown[] | undefined, i: number) => String((row || [])[i] ?? '').trim();
const isLabel = (row: unknown[] | undefined, label: string) => cell(row, 0).toLowerCase() === label.toLowerCase();
const DAY_COL = 4;

export function parseHorarioMatrix(rows: unknown[][]): HorarioBlock[] {
  const blocks: HorarioBlock[] = [];
  let i = 0;
  while (i < rows.length) {
    if (!isLabel(rows[i], 'Cliente:')) { i++; continue; }
    const block: HorarioBlock = { cliente: cell(rows[i], 2), provincia: '', zona: '', ciudad: '', nominativo: '', servicio: '', dayHeaders: [], employees: [] };
    let j = i + 1;
    // Header rows until the day-number row (first row whose column E is a number).
    let dayNumRow = -1;
    for (; j < rows.length && j < i + 15; j++) {
      const r = rows[j];
      if (isLabel(r, 'Cliente:')) break;
      if (isLabel(r, 'Provincia:')) block.provincia = cell(r, 2);
      else if (isLabel(r, 'Zona:')) block.zona = cell(r, 2);
      else if (isLabel(r, 'Nominativo:')) {
        block.nominativo = cell(r, 2);
        const ci = (r || []).findIndex(v => String(v).trim().toLowerCase() === 'ciudad:');
        if (ci >= 0) block.ciudad = (r || []).slice(ci + 1).map(v => String(v).trim()).find(Boolean) || '';
      } else if (isLabel(r, 'Servicio:')) block.servicio = cell(r, 2);
      else if (/^\d+$/.test(cell(r, DAY_COL))) { dayNumRow = j; break; }
    }
    if (dayNumRow < 0) { i = j; continue; }
    const nums = rows[dayNumRow] || [];
    const names = rows[dayNumRow - 1] || [];
    for (let c = DAY_COL; c < nums.length; c++) {
      const n = cell(nums, c);
      if (n) block.dayHeaders.push({ dayName: cell(names, c), dayNum: n });
    }
    j = dayNumRow + 1;
    while (j < rows.length && cell(rows[j], 1) && !isLabel(rows[j], 'Cliente:')) {
      const r = rows[j];
      block.employees.push({ nombre: cell(r, 1), codes: block.dayHeaders.map((_, idx) => cell(r, DAY_COL + idx).toUpperCase()) });
      j++;
    }
    blocks.push(block);
    i = j;
  }
  return blocks;
}

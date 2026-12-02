/** Normalized views over boot data + the local queue, so lists show records instantly (also offline). */
import { useMemo } from 'react';
import { useMobile } from '../store';
import type { Json, QueuedOp } from '../store';
import { horaLocal } from './M1_ui';

export interface Visita { uuid?: string; nombres: string; cedula: string; area: string; responsable: string; empresa: string; horaIngreso: string; horaSalida: string; pending?: boolean }
export interface Vehiculo { uuid?: string; placa: string; nombre: string; cedula: string; tipo: string; empresa: string; horaIngreso: string; horaSalida: string; pending?: boolean }
export interface EmpleadoReg { uuid?: string; nombre: string; cedula: string; area: string; cargo: string; horaIngreso: string; horaSalida: string; pending?: boolean }

const salidaHora = (queue: QueuedOp[], ref?: string) => {
  if (!ref) return '';
  const op = queue.find(o => o.ref === ref && o.action === 'salida');
  return op ? horaLocal(op.at) : '';
};
const dash = (v: unknown) => (v && v !== '—' ? String(v) : '');

export function useOnSite() {
  const { boot, queue } = useMobile();
  return useMemo(() => {
    const en = boot?.enSede || { visitas: [], vehiculos: [], empleados: [] };
    const creates = (tipo: string) => queue.filter(o => o.tipo === tipo && o.action === 'create').reverse();
    const serverIds = (list: Json[]) => new Set(list.map(r => r?._uuid).filter(Boolean));

    const vIds = serverIds(en.visitas);
    const visitas: Visita[] = [
      ...creates('visita').filter(o => !vIds.has(o.uuid)).map(o => ({ uuid: o.uuid, nombres: o.data.nombres, cedula: o.data.cedula, area: o.data.area, responsable: o.data.responsable, empresa: o.data.empresa, horaIngreso: horaLocal(o.at), horaSalida: '', pending: true })),
      ...en.visitas.map((b: Json) => ({ uuid: b._uuid, nombres: b.visitante, cedula: b.cedula || '', area: b.area || '', responsable: b.responsable || '', empresa: b.empresa || '', horaIngreso: b.fecha || '', horaSalida: dash(b.horaSalida) })),
    ].map(v => ({ ...v, horaSalida: v.horaSalida || salidaHora(queue, v.uuid) }));

    const hIds = serverIds(en.vehiculos);
    const vehiculos: Vehiculo[] = [
      ...creates('vehiculo').filter(o => !hIds.has(o.uuid)).map(o => ({ uuid: o.uuid, placa: String(o.data.placa || '').toUpperCase(), nombre: o.data.nombre, cedula: o.data.cedula, tipo: o.data.tipo, empresa: o.data.empresa, horaIngreso: horaLocal(o.at), horaSalida: '', pending: true })),
      ...en.vehiculos.map((v: Json) => ({ uuid: v._uuid, placa: v.placa, nombre: v.conductor, cedula: v.cedula || '', tipo: v.tipo || '', empresa: v.empresa || '', horaIngreso: v.horaIngreso, horaSalida: dash(v.horaSalida) })),
    ].map(v => ({ ...v, horaSalida: v.horaSalida || salidaHora(queue, v.uuid) }));

    const eIds = serverIds(en.empleados);
    const empleados: EmpleadoReg[] = [
      ...creates('empleado').filter(o => !eIds.has(o.uuid)).map(o => ({ uuid: o.uuid, nombre: o.data.nombre, cedula: o.data.cedula, area: o.data.area, cargo: o.data.cargo, horaIngreso: horaLocal(o.at), horaSalida: '', pending: true })),
      ...en.empleados.map((e: Json) => ({ uuid: e._uuid, nombre: e.empleado, cedula: e.cedula || '', area: e.area || '', cargo: e.cargo || '', horaIngreso: e.horaIngreso, horaSalida: dash(e.horaSalida) })),
    ].map(v => ({ ...v, horaSalida: v.horaSalida || salidaHora(queue, v.uuid) }));

    return { visitas, vehiculos, empleados };
  }, [boot, queue]);
}

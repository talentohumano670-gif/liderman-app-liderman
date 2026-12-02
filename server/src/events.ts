import { EventEmitter } from 'node:events';

/** In-process bus that feeds the SSE stream (/api/stream). */
export const bus = new EventEmitter();
bus.setMaxListeners(1000);

export type BusEvent =
  | { type: 'state'; key: string; version: number }
  | { type: 'gps'; usuarioId: number; lat: number; lng: number; at: string }
  | { type: 'alerta'; tipo: string; usuario: string; cliente: string; at: string };

export const publish = (e: BusEvent) => bus.emit('event', e);

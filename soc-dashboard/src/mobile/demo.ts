/** Offline demo mode (no server): builds the bootstrap payload from the design's seed data. */
import { initialState as s } from '../store/seed';
import type { Bootstrap } from './store';
import type { SessionUser } from '../shared/api';

export function demoBootstrap(rol: 'agente' | 'lider'): Bootstrap {
  const user: SessionUser = rol === 'agente'
    ? { id: 1, username: 'demo.agente', nombres: 'Cárdenas Izquierdo Luis Augusto', tipo: 'liderman', perfil: 'Agente', permisos: [], activo: true }
    : { id: 3, username: 'demo.lider', nombres: 'Salas Rengifo Jorge', tipo: 'liderman', perfil: 'Líder Zonal', permisos: [], activo: true };
  const cliente = s.clientes[0];
  const unidad = cliente.unidades[0];
  const people: Record<number, string> = { 1: 'Cárdenas Izquierdo Luis Augusto', 2: 'Bravo Mendoza Ana Lucía', 3: 'Salas Rengifo Jorge', 4: 'Santos Vera Wilmer', 5: 'Rivas Torres Carlos', 6: 'Paredes Loor Marcelo' };
  // In the demo the Líder Zonal supervises every client.
  const zonal = s.clientes.map((c: { id: number; nombre: string; unidades: { agentesIds: number[] }[] }) => ({
    id: c.id, nombre: c.nombre, logo: '',
    unidades: c.unidades.map(u => ({ ...u, agentes: u.agentesIds.map((id, i) => ({ id, nombres: people[id] || `Agente ${id}`, foto: '', perfil: 'Agente', activo: i === 0 })) })),
  }));
  return {
    user, serverTime: new Date().toISOString(),
    cliente: { id: cliente.id, nombre: cliente.nombre, lat: cliente.lat, lng: cliente.lng, logo: '' },
    unidad: { ...unidad, puntosRonda: unidad.puntosRonda || [
      { id: 1, nombre: 'Garita Principal', lat: '-2.1712', lng: '-79.9220', hora: '08:00', horario: '08:00', tipo: 'Obligatorio' },
      { id: 2, nombre: 'Perímetro Norte', lat: '-2.1706', lng: '-79.9216', hora: '10:00', horario: '10:00', tipo: 'Obligatorio' },
      { id: 3, nombre: 'Bodega', lat: '-2.1716', lng: '-79.9227', hora: '12:00', horario: '12:00', tipo: 'Aleatorio' },
    ] },
    horario: s.horarioZonas?.[0] || null,
    catalogo: { categorias: s.incCategorias, areas: s.incAreas },
    eventos: s.events, colaboradores: s.colaboradores,
    enSede: {
      visitas: s.bitacoras.map((b: object, i: number) => ({ ...b, _uuid: `00000000-0000-4000-8000-00000000000${i}`, estado: 'En Sede' })),
      vehiculos: s.vehicularLog.filter((v: { horaSalida: string }) => v.horaSalida === '—').map((v: object, i: number) => ({ ...v, _uuid: `20000000-0000-4000-8000-00000000000${i}` })),
      empleados: s.empleadosLog.filter((e: { horaSalida: string }) => e.horaSalida === '—'),
    },
    asistenciaActiva: null,
    consignas: s.consignasLog, rondas: s.rondas, incidencias: s.incidenciasMovil.map((x: object, i: number) => ({ ...x, _uuid: `10000000-0000-4000-8000-00000000000${i}`, fotos: [] })),
    zonal, numeroAdmin: s.liderbot.numeroAdmin, liderbotNumero: s.liderbot.numero,
    asistenciaHistorial: s.asistenciaAgentesLog.filter((a: { nombre: string }) => a.nombre === 'Luis Cárdenas'),
  };
}

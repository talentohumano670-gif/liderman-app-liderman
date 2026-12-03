/** Static catalogs and demo fixtures that lived as instance fields on the prototype component. */

export interface Person { id: number; name: string; role: 'agentes' | 'supervisores'; status: 'online' | 'idle' | 'offline' }

export const people: Person[] = [
  { id: 1, name: 'Cárdenas Izquierdo Luis Augusto', role: 'agentes', status: 'online' },
  { id: 2, name: 'Bravo Mendoza Ana Lucía', role: 'supervisores', status: 'online' },
  { id: 3, name: 'Salas Rengifo Jorge', role: 'supervisores', status: 'idle' },
  { id: 4, name: 'Santos Vera Wilmer', role: 'agentes', status: 'online' },
  { id: 5, name: 'Rivas Torres Carlos', role: 'agentes', status: 'offline' },
  { id: 6, name: 'Paredes Loor Marcelo', role: 'supervisores', status: 'online' },
];

/** GPS trails per person, in map-percentage coordinates (x, y). */
export const trails: Record<number, [number, number][]> = {
  1: [[15, 20], [25, 28], [35, 30], [42, 29], [45, 30]],
  2: [[70, 50], [58, 52], [50, 53], [46, 55], [45, 55]],
  3: [[80, 18], [70, 20], [65, 22], [65, 25]],
  4: [[15, 58], [22, 61], [28, 63], [30, 65]],
  5: [[85, 55], [78, 57], [75, 59], [75, 60]],
  6: [[65, 35], [58, 37], [55, 39], [55, 40]],
};

export const modulesCatalog = ['Monitor Operativo', 'Dashboard Bitácoras', 'Ubicación GPS', 'Eventos y Avisos', 'Clientes y Sedes', 'Puntos de Control', 'Liderbot', 'Reportería'];
export const perfilesLiderman = ['Agente', 'Líder Zonal', 'Coordinador', 'Supervisor', 'Administrador'];
export const perfilesCliente = ['Gerente', 'Jefe', 'Operador', 'Supervisor'];
export const clienteCatalog = ['Cisco Systems Ecuador', 'Climas del Guayas', 'Banco Litoral', 'Transportes Pesados Gye'];
export const zonaCatalog = ['Zona Norte', 'Zona Sur', 'Zona Centro', 'Zona Este'];

export const zonaRegions = [
  { label: 'Guayaquil', zonas: ['Zona 1', 'Zona 2', 'Zona 3', 'Zona 4', 'Zona 5', 'Zona 17'] },
  { label: 'Quito', zonas: ['Zona 7', 'Zona 8', 'Zona 9'] },
  { label: 'Cuenca', zonas: ['Zona 13'] },
  { label: 'Oriente', zonas: ['Zona 10', 'Zona 11', 'Zona 12', 'Zona 15', 'Zona 16'] },
];

/** Shift code colors for the schedule grid (F libre, D día, N noche, V vacaciones). */
export const codeColor = (code: string) => ({ F: '#f6b93b', D: '#B9B0FF', N: '#3C2C85', V: '#16c98d' } as Record<string, string>)[code] || '#0B0F1A';

export type View =
  | 'monitor' | 'dashboard' | 'tracking' | 'eventos' | 'zonas' | 'clientes' | 'puntos' | 'usuarios' | 'dispositivos'
  | 'liderbot' | 'biblioteca' | 'departamentos' | 'horarios' | 'marcaciones' | 'catincidencias' | 'auditoria';

export const menuDefs: { icon: string; label: string; view: View; color?: string }[] = [
  { icon: 'ri-dashboard-line', label: 'Command Center', view: 'monitor' },
  { icon: 'ri-line-chart-line', label: 'Visión Estratégica', view: 'dashboard', color: '#6A5AE0' },
  { icon: 'ri-map-pin-user-fill', label: 'Radar Operativo', view: 'tracking', color: '#16c98d' },
  { icon: 'ri-calendar-event-fill', label: 'Feed de Impacto', view: 'eventos', color: '#6A5AE0' },
  { icon: 'ri-map-2-line', label: 'Zonas y Responsables', view: 'zonas', color: '#16c98d' },
  { icon: 'ri-building-line', label: 'Socios Estratégicos', view: 'clientes' },
  { icon: 'ri-keyboard-fill', label: 'CyberKey', view: 'puntos' },
  { icon: 'ri-group-fill', label: 'Róster Operativo', view: 'usuarios' },
  { icon: 'ri-device-line', label: 'Ecosistema Móvil', view: 'dispositivos' },
  { icon: 'ri-robot-2-fill', label: 'Liderbot', view: 'liderbot', color: '#16c98d' },
  { icon: 'ri-archive-drawer-fill', label: 'Biblioteca Digital', view: 'biblioteca', color: '#f6b93b' },
  { icon: 'ri-building-2-fill', label: 'Estructura Central', view: 'departamentos', color: '#6A5AE0' },
  { icon: 'ri-time-line', label: 'Horarios', view: 'horarios', color: '#6A5AE0' },
  { icon: 'ri-map-pin-time-line', label: 'Marcaciones de Rondas', view: 'marcaciones', color: '#16c98d' },
  { icon: 'ri-list-settings-line', label: 'Catálogo Incidencias', view: 'catincidencias', color: '#f1556c' },
  { icon: 'ri-file-2-fill', label: 'Log Auditoría', view: 'auditoria' },
];

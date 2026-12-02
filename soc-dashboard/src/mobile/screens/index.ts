import type { ComponentType } from 'react';
import Home from './Home';
import General from './General';
import Vehicular from './Vehicular';
import Empleados from './Empleados';
import Asistencia from './Asistencia';
import Incidencias from './Incidencias';
import Rondas from './Rondas';
import Consignas from './Consignas';
import Horarios from './Horarios';
import Perfil from './Perfil';
import Liderbot from './Liderbot';
import Empresas from './Empresas';
import IncidenciasZonal from './IncidenciasZonal';

export type Screen = 'home' | 'general' | 'vehicular' | 'empleados' | 'asistencia' | 'incidencias' | 'rondas' | 'consignas' | 'horarios' | 'perfil' | 'liderbot' | 'empresas' | 'incidencias-zonal';

/** Screen id → component. Every screen receives `go(screen)`. */
export const screens: Record<Screen, ComponentType<{ go: (screen: string) => void }>> = {
  home: Home, general: General, vehicular: Vehicular, empleados: Empleados, asistencia: Asistencia, incidencias: Incidencias,
  rondas: Rondas, consignas: Consignas, horarios: Horarios, perfil: Perfil, liderbot: Liderbot,
  empresas: Empresas, 'incidencias-zonal': IncidenciasZonal,
};

/** Bitácoras sheet (center button) for the agent role, as in the design. */
export const sheetBitacoras: { key: Screen; label: string; icon: string; color: string }[] = [
  { key: 'home', label: 'Inicio', icon: 'ri-home-5-line', color: '#6A5AE0' },
  { key: 'vehicular', label: 'Bitácora Vehicular', icon: 'ri-truck-line', color: '#6A5AE0' },
  { key: 'incidencias', label: 'Incidencias', icon: 'ri-error-warning-line', color: '#f1556c' },
  { key: 'asistencia', label: 'Asistencia', icon: 'ri-user-star-line', color: '#16c98d' },
  { key: 'empleados', label: 'Empleados', icon: 'ri-team-line', color: '#16c98d' },
  { key: 'rondas', label: 'Rondas', icon: 'ri-route-line', color: '#f6b93b' },
  { key: 'consignas', label: 'Consignas', icon: 'ri-file-list-3-line', color: '#f6b93b' },
  { key: 'horarios', label: 'Horarios', icon: 'ri-time-line', color: '#6A5AE0' },
];

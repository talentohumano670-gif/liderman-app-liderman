import type { ComponentType } from 'react';
import type { View } from '../lib/constants';
import Monitor from './Monitor';
import Dashboard from './Dashboard';
import Tracking from './Tracking';
import Eventos from './Eventos';
import Clientes from './Clientes';
import Zonas from './Zonas';
import Puntos from './Puntos';
import Usuarios from './Usuarios';
import Dispositivos from './Dispositivos';
import Liderbot from './Liderbot';
import Biblioteca from './Biblioteca';
import Departamentos from './Departamentos';
import Horarios from './Horarios';
import Marcaciones from './Marcaciones';
import CatIncidencias from './CatIncidencias';
import Auditoria from './Auditoria';

/** View id → module component. */
export const modules: Record<View, ComponentType> = {
  monitor: Monitor,
  dashboard: Dashboard,
  tracking: Tracking,
  eventos: Eventos,
  zonas: Zonas,
  clientes: Clientes,
  puntos: Puntos,
  usuarios: Usuarios,
  dispositivos: Dispositivos,
  liderbot: Liderbot,
  biblioteca: Biblioteca,
  departamentos: Departamentos,
  horarios: Horarios,
  marcaciones: Marcaciones,
  catincidencias: CatIncidencias,
  auditoria: Auditoria,
};

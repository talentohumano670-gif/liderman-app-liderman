/* Seed data ported verbatim from the design prototype (SOC Dashboard.dc.html, Component.state). */
/* eslint-disable */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const initialState: Record<string, any> = {
  view: 'monitor',
  monitorTab: 'alarmas',
  monitorFiltro: { clienteId: '', fechaInicio: '', fechaFin: '', busqueda: '' },
  dashboardSubview: 'resumen',
  clock: new Date().toLocaleTimeString('es-EC'),
  gaugeValue: 94,
  trackingRole: 'supervisores',
  trackingSearch: '',
  selectedPersonId: 1,
  mapMode: 'mapa',
  showEventModal: false,
  clienteFilterOpen: false,
  zonaFilterOpen: false,
  showClienteModal: false,
  showUnidadModal: false,
  qrModal: { title:'', subtitle:'', code:'', tipoLabel:'', imgSrc:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBTAA7', clienteNombre:'', unidadNombre:'', zona:'', scanLabel:'' },
  qrModalOpen: false,
  liderbot: {
    connected: true,
    numero: '+593 99 123 4567',
    numeroAdmin: '+593 98 765 4321',
    enabled: true,
    schedules: [
      { id: 1, dias: 'Lun - Vie', inicio: '19:00', fin: '07:00', activo: true },
      { id: 2, dias: 'Sáb - Dom', inicio: '00:00', fin: '23:59', activo: true }
    ],
    capabilities: { generarCodigos: true, cerrarSesiones: true, dialogo: true }
  },
  bibliotecaOpenKey: null,
  biblioFiltro: { fechaInicio: '', fechaFin: '', clienteId: '', unidadId: '', todasSucursales: true, consultado: false },
  deptoClienteSel: '',
  deptoUnidadSel: '',
  showColaboradorModal: false,
  colaboradorForm: { nombres: '', cedula: '', celular: '', area: '', cargo: '', estado: 'Activo', fechaInicio: '', fechaFin: '' },
  showColaboradorQr: null,
  bulkQrSummary: null,
  showUserMenu: false,
  incCategorias: [
    { id: 1, nombre: 'Falla de Equipos', subcategorias: [{ id: 1, nombre: 'Cámara CCTV', prioridad: 'Media' }, { id: 2, nombre: 'Sensor de Puerta', prioridad: 'Baja' }] },
    { id: 2, nombre: 'Seguridad Física', subcategorias: [{ id: 3, nombre: 'Intento de Intrusión', prioridad: 'Alta' }, { id: 4, nombre: 'Objeto Sospechoso', prioridad: 'Alta' }] },
    { id: 3, nombre: 'Orden y Limpieza', subcategorias: [{ id: 5, nombre: 'Área Desordenada', prioridad: 'Baja' }, { id: 6, nombre: 'Luminaria Averiada', prioridad: 'Media' }] }
  ],
  incidenciasMovil: [
    { fecha: '21/08/2026', hora: '09:40', agente: 'Luis Cárdenas', asunto: 'Luminaria averiada en garita 2', categoria: 'Orden y Limpieza', subcategoria: 'Luminaria Averiada', prioridad: 'Media', departamento: 'Operativa', area: 'Garita Principal', comentario: 'Se reportó a mantenimiento eléctrico',
      fechaRevision: '21/08/2026 10:15', supervisorRevision: 'Ana Bravo', fechaFinalizada: '', finalizadoPor: '', tiempoFinalizado: '', estado: 'En Revisión' },
    { fecha: '20/08/2026', hora: '15:05', agente: 'Wilmer Santos', asunto: 'Cámara CCTV sin señal', categoria: 'Falla de Equipos', subcategoria: 'Cámara CCTV', prioridad: 'Media', departamento: 'Operativa', area: 'Perímetro', comentario: 'Cámara 4 sin transmisión desde las 14:50',
      fechaRevision: '20/08/2026 15:40', supervisorRevision: 'Jorge Salas', fechaFinalizada: '20/08/2026 16:20', finalizadoPor: 'Jorge Salas (Líder Zonal)', tiempoFinalizado: '1h 15m', estado: 'Finalizado' }
  ],
  incAreas: [
    { id: 1, nombre: 'Garita Principal' }, { id: 2, nombre: 'Perímetro' }, { id: 3, nombre: 'Bodega' }, { id: 4, nombre: 'Andenes' }
  ],
  newCatNombre: '',
  newSubcatCatId: '', newSubcatNombre: '', newSubcatPrioridad: 'Media',
  newAreaNombre: '', catImportError: '',
  showMarcacionModal: false,
  marcForm: { clienteId: '', unidadId: '', nombre: '', lat: '', lng: '', horario: '', tipoObligatorio: true, tipoAleatorio: false, veces: 1 },
  horarioZonas: [],
  horarioActiveZona: null,
  showHorarioZonaModal: false,
  horarioZonaInput: '',
  horarioResponsableInput: '',
  horarioPendingFile: null,
  horarioParseError: '',
  auditLog: [
    { id: 1, fecha: '21/08/2026', horaInicio: '02:14', horaFin: '02:15', error: 'Fallo de sincronización GPS en Radar Operativo', resueltoPor: 'Liderbot', estado: 'Resuelto' },
    { id: 2, fecha: '21/08/2026', horaInicio: '03:40', horaFin: '03:42', error: 'Tiempo de espera agotado al generar código de traslado', resueltoPor: 'Liderbot', estado: 'Resuelto' },
    { id: 3, fecha: '20/08/2026', horaInicio: '23:05', horaFin: '23:20', error: 'Carga masiva de colaboradores con formato inválido', resueltoPor: 'Administrador', estado: 'Resuelto' },
    { id: 4, fecha: '20/08/2026', horaInicio: '15:50', horaFin: '—', error: 'Dispositivo móvil sin reportar ubicación por más de 30 min', resueltoPor: '—', estado: 'Pendiente' }
  ],
  colaboradores: [
    { id: 1, clienteId: 1, unidadId: 1, nombres: 'Diana Zambrano Uribe', cedula: '0912345678', celular: '+593 99 111 2233', area: 'Operaciones TI', cargo: 'Analista de Datacenter', estado: 'Activo', fechaInicio: '', fechaFin: '' },
    { id: 2, clienteId: 1, unidadId: 1, nombres: 'Roberto Chávez Solano', cedula: '0923456789', celular: '+593 98 222 3344', area: 'Mantenimiento', cargo: 'Técnico Eléctrico', estado: 'Con Permiso', fechaInicio: '22/08/2026', fechaFin: '25/08/2026' }
  ],
  showUserModal: false,
  userForm: {
    tipo: 'liderman', nombres: '', cedula: '', password: '', correo: '', telefono: '',
    username: '', perfil: '', permisos: []
  },
  users: [
    { id: 1, tipo: 'liderman', nombres: 'Ana Lucía Bravo Mendoza', username: 'abravo', perfil: 'Supervisor', correo: 'ana.bravo@liderman.com.ec', permisos: ['Monitor Operativo', 'Dashboard Bitácoras', 'Ubicación GPS'], fechaCreacion: '15/07/2026', activo: true },
    { id: 2, tipo: 'cliente', nombres: 'Marcelo Paredes Loor', username: 'mparedes.cisco', perfil: 'Jefe', correo: 'm.paredes@cisco.com', permisos: ['Dashboard Bitácoras', 'Reportería'], fechaCreacion: '02/08/2026', activo: false }
  ],
  puntoClienteSel: '',
  puntoUnidadSel: '',
  transferCodes: [],
  attentionLog: [
    { id: 1, fecha: '20/08/2026', hora: '23:15', usuario: 'Luis Cárdenas', motivo: 'Código de ronda', estado: 'Cerrado', escalado: false },
    { id: 2, fecha: '21/08/2026', hora: '01:40', usuario: 'Carlos Rivas', motivo: 'Cierre de sesión', estado: 'Cerrado', escalado: false },
    { id: 3, fecha: '21/08/2026', hora: '03:05', usuario: 'Wilmer Santos', motivo: 'Consulta de incidencia compleja', estado: 'No Atendido', escalado: true }
  ],
  liderbotChat: [
    { from: 'user', text: 'Necesito el código de ronda de mi unidad', time: '23:14' },
    { from: 'bot', text: 'Hola, soy Liderbot. Genero el código de ronda para tu unidad asignada. ¿Cuál es el nombre de tu unidad?', time: '23:14' },
    { from: 'user', text: 'Data Center Principal', time: '23:15' },
    { from: 'bot', text: 'Código generado: UN-1. Válido por 10 minutos.', time: '23:15' },
    { from: 'user', text: 'Quiero cerrar mi sesión, terminé turno', time: '05:40' },
    { from: 'bot', text: 'Sesión cerrada correctamente. Buen descanso.', time: '05:40' }
  ],
  newScheduleDia: '', newScheduleInicio: '', newScheduleFin: '',
  expandedClienteIds: [1],
  activeClienteId: null,
  clienteSearch: '',
  showUnidadAgentesModal: false,
  unidadAgentesView: { nominativo: '', zona: '', clienteNombre: '', agentes: [], noAgentes: true },
  clienteForm: { nombre: '', lat: '', lng: '' },
  unidadForm: { clienteId: null, nominativo: '', lat: '', lng: '', zona: '', responsable: '', agentesIds: [], imei: '' },
  // Zonas operativas con su Líder Zonal responsable (módulo Zonas y Responsables).
  zonas: [
    { id: 1, nombre: 'Zona 1', region: 'Guayaquil', responsable: 'Jorge Salas', telefono: '', correo: '' },
    { id: 2, nombre: 'Zona 2', region: 'Guayaquil', responsable: '', telefono: '', correo: '' },
    { id: 3, nombre: 'Zona 3', region: 'Guayaquil', responsable: 'Ana Bravo', telefono: '', correo: '' },
    { id: 4, nombre: 'Zona 4', region: 'Guayaquil', responsable: '', telefono: '', correo: '' },
    { id: 5, nombre: 'Zona 5', region: 'Guayaquil', responsable: '', telefono: '', correo: '' },
    { id: 6, nombre: 'Zona 17', region: 'Guayaquil', responsable: '', telefono: '', correo: '' },
    { id: 7, nombre: 'Zona 7', region: 'Quito', responsable: '', telefono: '', correo: '' },
    { id: 8, nombre: 'Zona 8', region: 'Quito', responsable: '', telefono: '', correo: '' },
    { id: 9, nombre: 'Zona 9', region: 'Quito', responsable: '', telefono: '', correo: '' },
    { id: 10, nombre: 'Zona 13', region: 'Cuenca', responsable: '', telefono: '', correo: '' },
    { id: 11, nombre: 'Zona 10', region: 'Oriente', responsable: '', telefono: '', correo: '' },
    { id: 12, nombre: 'Zona 11', region: 'Oriente', responsable: '', telefono: '', correo: '' },
    { id: 13, nombre: 'Zona 12', region: 'Oriente', responsable: '', telefono: '', correo: '' },
    { id: 14, nombre: 'Zona 15', region: 'Oriente', responsable: '', telefono: '', correo: '' },
    { id: 15, nombre: 'Zona 16', region: 'Oriente', responsable: '', telefono: '', correo: '' }
  ],
  clientes: [
    { id: 1, nombre: 'Cisco Systems Ecuador', lat: '-2.1710', lng: '-79.9224', zona: 'Zona 3', responsable: 'Ana Bravo', unidades: [
      { id: 1, nominativo: 'Data Center Principal', lat: '-2.1712', lng: '-79.9220', zona: 'Zona 3', responsable: 'Ana Bravo', agentesIds: [1, 4], imei: '359123456789012' }
    ] },
    { id: 2, nombre: 'Climas del Guayas', lat: '-2.1489', lng: '-79.9020', zona: 'Zona 1', responsable: 'Jorge Salas', unidades: [
      { id: 2, nominativo: 'Azotea / Chiller', zona: 'Zona 1', lat: '-2.1490', lng: '-79.9018', responsable: 'Jorge Salas', agentesIds: [5], imei: '359987654321098' }
    ] }
  ],
  eventForm: { titulo: '', lugar: '', fecha: '', hora: '', comentario: '', clientesSel: [], zonasSel: [] },
  events: [
    { titulo: 'Simulacro de Evacuación', fecha: '25/08/2026', hora: '10:00', lugar: 'Data Center - Cisco Systems Ecuador', comentario: 'Se realizará simulacro general de evacuación con apoyo de bomberos. Agentes deben reforzar puntos de salida.', destinatarios: ['Cisco Systems Ecuador', 'Zona Norte'] },
    { titulo: 'Capacitación Uso de Extintores', fecha: '28/08/2026', hora: '15:30', lugar: 'Auditorio Climas del Guayas', comentario: 'Capacitación obligatoria para agentes y supervisores del turno tarde.', destinatarios: ['Climas del Guayas'] }
  ],
  eventos: [
    {tipo:'PÁNICO',tipoColor:'#f1556c',fecha:'21/08 13:42',estado:'VIGENTE',estColor:'#f1556c',usuario:'Luis Cárdenas',cliente:'Cisco Systems Ecuador - Data Center',observaciones:'Botón activado por error, se confirmó vía llamada'},
    {tipo:'EMERGENCIA',tipoColor:'#f6b93b',fecha:'21/08 12:10',estado:'ATENDIDO',estColor:'#16c98d',usuario:'Ana Bravo',cliente:'Climas del Guayas - Azotea',observaciones:'Fuga de refrigerante controlada, sin heridos'},
    {tipo:'BOTÓN PÁNICO',tipoColor:'#6A5AE0',fecha:'21/08 09:55',estado:'ATENDIDO',estColor:'#16c98d',usuario:'Jorge Salas',cliente:'Banco Litoral - Bóveda',observaciones:'Prueba mensual de protocolo, sin novedad'}
  ],
  novedades: [
    {estado:'ACTIVO',estColor:'#f6b93b',fecha:'21/08 13:10',prioridad:'ALTA',prColor:'#f1556c',asunto:'Falla sensor puerta 3',usuario:'Wilmer Santos',observaciones:'Se reportó a mantenimiento, pendiente repuesto',fechaRevision:'',supervisorRevision:'',fechaFinalizada:'',finalizadoPor:'',tiempoFinalizado:''},
    {estado:'EN REVISIÓN',estColor:'#6A5AE0',fecha:'21/08 08:30',prioridad:'MEDIA',prColor:'#f6b93b',asunto:'Vehículo sin autorización',usuario:'Carlos Rivas',observaciones:'Vehículo retirado tras verificación de identidad',fechaRevision:'21/08 09:05',supervisorRevision:'Ana Bravo',fechaFinalizada:'',finalizadoPor:'',tiempoFinalizado:''},
    {estado:'FINALIZADO',estColor:'#16c98d',fecha:'20/08 22:05',prioridad:'BAJA',prColor:'#16c98d',asunto:'Luminaria averiada garita 2',usuario:'Marcelo Paredes',observaciones:'Se notificó a mantenimiento eléctrico',fechaRevision:'20/08 22:30',supervisorRevision:'Jorge Salas',fechaFinalizada:'21/08 07:10',finalizadoPor:'Jorge Salas (Líder Zonal)',tiempoFinalizado:'8h 40m'}
  ],
  asistenciaAgentesLog: [
    { fecha: '21/08/2026', horaIngreso: '06:00', horaSalida: '—', tiempoLabor: 'En curso', nombre: 'Luis Cárdenas', estado: 'Activo', cliente: 'Cisco Systems Ecuador', unidad: 'Data Center Principal', perfil: 'Agente', foto: 'https://ui-avatars.com/api/?name=Luis+Cardenas&background=6A5AE0&color=fff&size=64' },
    { fecha: '20/08/2026', horaIngreso: '22:00', horaSalida: '06:00', tiempoLabor: '8h 00m', nombre: 'Ana Bravo', estado: 'Turno Finalizado', cliente: 'Climas del Guayas', unidad: 'Azotea / Chiller', perfil: 'Supervisor', foto: 'https://ui-avatars.com/api/?name=Ana+Bravo&background=16c98d&color=fff&size=64' }
  ],
  turnos: [
    {ingreso:'06:00',salida:'—',usuario:'Luis Cárdenas',perfil:'Agente',cliente:'Garita Principal Gye',estado:'INGRESO ACTIVO',estColor:'#16c98d',observaciones:'Relevo puntual, sin novedad'},
    {ingreso:'22:00',salida:'06:00',usuario:'Ana Bravo',perfil:'Supervisor',cliente:'Bóveda Samborondón',estado:'SALIDA REGISTRADA',estColor:'#f6b93b',observaciones:'Turno completo, entrega de novedades al relevo'}
  ],
  consignasLog: [
    { Asunto: 'Verificar cierre de ventanas piso 2', 'De Quién': 'Ana Bravo (Supervisor)', 'A Quién': 'Luis Cárdenas', 'Fecha Recibido': '20/08/2026', 'Fecha Finalización': '21/08/2026', 'Agente Entregó': 'Ana Bravo', 'Agente Receptó': '—', Estado: 'Pendiente', 'Días de Retraso': 2 },
    { Asunto: 'Reportar novedades de cámara 4', 'De Quién': 'Jorge Salas (Líder Zonal)', 'A Quién': 'Wilmer Santos', 'Fecha Recibido': '19/08/2026', 'Fecha Finalización': '19/08/2026', 'Agente Entregó': 'Jorge Salas', 'Agente Receptó': 'Wilmer Santos', Estado: 'Finalizada', 'Días de Retraso': 0 }
  ],
  hombreOperativo: [
    {estado:'REGISTRADO',estColor:'#f6b93b',fecha:'13:30',usuario:'Jorge Salas',cliente:'Data Center Cisco',observaciones:'Confirmación de enlace de voz correcta'},
    {estado:'REVISADO',estColor:'#16c98d',fecha:'11:00',usuario:'Wilmer Santos',cliente:'Andén 03',observaciones:'Sin novedades reportadas'}
  ],
  rondasSup: [
    {fecha:'21/08 13:05',supervisor:'Ana Bravo',guardia:'Luis Cárdenas',lat:'-2.1710, -79.9224',cliente:'Garita Principal Gye',observaciones:'Uniforme y equipo completos'},
    {fecha:'21/08 09:40',supervisor:'Jorge Salas',guardia:'Carlos Rivas',lat:'-2.1489, -79.9020',cliente:'Bóveda Samborondón',observaciones:'Se corrigió postura de vigilancia en garita'}
  ],
  rondas: [
    {fecha:'21/08',horario:'12:00-13:00',ronda:'Ronda Perímetro A',agente:'Luis Cárdenas',punto:'Garita Principal',estado:'FINALIZADA',estColor:'#16c98d',observaciones:'Todos los puntos de control marcados'},
    {fecha:'21/08',horario:'13:00-14:00',ronda:'Ronda Bodega',agente:'Wilmer Santos',punto:'Andén 03',estado:'EN PROCESO',estColor:'#f6b93b',observaciones:'Punto 3 pendiente de marcación'}
  ],
  bitacoras: [
    {fecha:'13:15',registrador:'Luis Cárdenas',visitante:'Ing. Marcelo Paredes',empresa:'Cisco Systems Ecuador',cliente:'Data Center'},
    {fecha:'11:00',registrador:'Ana Bravo',visitante:'Carlos Manuel Rivas',empresa:'Climas del Guayas',cliente:'Azotea / Chiller'}
  ],
  empleadosLog: [
    { fechaIngreso: '21/08/2026', fechaSalida: '21/08/2026', horaIngreso: '06:00', horaSalida: '14:00', totalHoras: '8h 00m', empleado: 'Marcelo Paredes Loor', registradoPor: 'Luis Cárdenas', cliente: 'Cisco Systems Ecuador', unidad: 'Data Center Principal', observaciones: 'Ingreso y salida sin novedad' },
    { fechaIngreso: '21/08/2026', fechaSalida: '21/08/2026', horaIngreso: '08:30', horaSalida: '17:15', totalHoras: '8h 45m', empleado: 'Carlos Manuel Rivas', registradoPor: 'Ana Bravo', cliente: 'Climas del Guayas', unidad: 'Azotea / Chiller', observaciones: 'Salida con 15 min de extensión autorizada' },
    { fechaIngreso: '20/08/2026', fechaSalida: '21/08/2026', horaIngreso: '22:00', horaSalida: '06:00', totalHoras: '8h 00m', empleado: 'Wilmer Santos Vera', registradoPor: 'Jorge Salas', cliente: 'Cisco Systems Ecuador', unidad: 'Data Center Principal', observaciones: 'Turno nocturno completo' }
  ],
  checkIn: [
    {fecha:'13:32',agente:'Luis Cárdenas',punto:'Garita Principal',cliente:'Cisco Systems Ecuador',lat:'-2.1710,-79.9224'},
    {fecha:'13:10',agente:'Carlos Rivas',punto:'Andén 03',cliente:'Transportes Pesados Gye',lat:'-2.1489,-79.9020'}
  ],
  vehicularLog: [
    { placa: 'GSX-4589', conductor: 'Juan Carlos Veloz', fechaIngreso: '21/08/2026', fechaSalida: '21/08/2026', horaIngreso: '08:15', horaSalida: '10:40', observaciones: 'Carga verificada, sin novedad' },
    { placa: 'PCD-9012', conductor: 'Wilmer Santos Vera', fechaIngreso: '21/08/2026', fechaSalida: '—', horaIngreso: '09:05', horaSalida: '—', observaciones: 'Aún en patio, descarga en proceso' },
    { placa: 'GBL-8821', conductor: 'Carlos Manuel Rivas', fechaIngreso: '20/08/2026', fechaSalida: '20/08/2026', horaIngreso: '14:20', horaSalida: '15:50', observaciones: 'Sello de seguridad roto, se notificó a supervisor' }
  ],
};

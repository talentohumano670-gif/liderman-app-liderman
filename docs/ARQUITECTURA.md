# App Liderman — Arquitectura y diccionario de datos

## Componentes
| Pieza | Tecnología | Función |
|---|---|---|
| SOC web (Command Center) | React 19 + TypeScript + Vite, ApexCharts, Leaflet/OpenStreetMap | Panel de administración y monitoreo |
| App celular (agente y líder zonal) | Misma base React, instalable como PWA (iOS/Android) y APK Android (Capacitor) | Bitácoras en campo, offline-first |
| API | Node 22 + Fastify 5, TypeScript, Zod | Autenticación, sincronización, tiempo real (SSE), Liderbot |
| Base de datos | PostgreSQL 16 | Datos operativos, auditoría, sesiones |
| IA | API de Claude (Anthropic) con herramientas | Liderbot en WhatsApp, app y panel |
| Infraestructura | Docker Compose (app + db + respaldos), detrás de proxy TLS (Caddy/Nginx) | Despliegue en el VPS del cliente |

Equivalencias con la proforma: FastAPI → Fastify, WebSockets → Server-Sent Events (tiempo real unidireccional servidor→SOC/app), React Native/SQLite → PWA/IndexedDB + APK Capacitor, Celery → tareas en el mismo proceso (volumen actual no lo requiere).

## Flujo de datos
1. El celular guarda cada registro en una **cola local (IndexedDB)** con un `uuid` y la hora real de captura.
2. Cuando hay señal envía lotes a `POST /api/sync`. El servidor registra la operación en `registros` (idempotente por `uuid+acción`) y la **proyecta** a la colección del SOC (`bitacoras`, `vehicularLog`, `incidenciasMovil`…).
3. El servidor publica un evento en `/api/stream` (SSE); el SOC recarga solo la colección cambiada.
4. El SOC (administrador) guarda cambios por colección con `PUT /api/state/:key` y control de versión optimista (409 si otro cambió primero).

## Diccionario de datos (PostgreSQL)
| Tabla | Campos principales | Uso |
|---|---|---|
| `usuarios` | id, username, password_hash (Argon2id), nombres, tipo (liderman/cliente), perfil, cedula, correo, telefono, foto, permisos[], activo, failed_attempts, locked_until, password_changed_at, extra (tipo de sangre, nacimiento…) | Róster Operativo y login |
| `sesiones` | id (uuid), usuario_id, device_id, device_label, canal (web/app), refresh_hash (SHA-256), prev_hash, ip, created_at, last_used, expires_at, revoked_at, revoked_by | Sesiones por dispositivo, cierre remoto |
| `soc_state` | key, value (JSONB), version, updated_at | Colecciones operativas del SOC (clientes y unidades, catálogos, bitácoras proyectadas, horarios, eventos, Liderbot) |
| `registros` | client_uuid, action, tipo, usuario_id, data (JSONB), captured_at, received_at | Registro crudo e inmutable de lo enviado por los celulares |
| `gps_posiciones` | client_uuid, usuario_id, lat, lng, accuracy, recorded_at | Recorridos del Radar Operativo |
| `presencia` | usuario_id, activo, desde, last_seen | Sesión abierta/cerrada en la app (Radar) |
| `transfer_codes` | code, cliente_id, unidad_id, generado_por, expires_at (20 min), used_at, used_by | CyberKey |
| `audit_log` | at, usuario, accion, detalle | Log de auditoría **inmutable** (trigger bloquea UPDATE/DELETE) |
| `push_subscriptions` | usuario_id, endpoint, keys | Notificaciones push |
| `server_secrets` | key, value | Claves VAPID generadas (no expuestas por la API) |

## Colecciones principales en `soc_state`
`clientes` (unidades con lat/lng, zona, responsable, agentesIds, IMEI, puntosRonda), `colaboradores`, `incCategorias`, `incAreas`, `horarioZonas`, `events`, `liderbot`, `attentionLog`, `liderbotChat`, y bitácoras: `bitacoras` (visitas), `vehicularLog`, `empleadosLog`, `asistenciaAgentesLog`, `turnos`, `incidenciasMovil`, `novedades`, `consignasLog`, `rondas`, `checkIn`, `rondasSup`, `eventos` (pánico/emergencia).

## Variables de entorno
Ver `server/.env.example`. Obligatorias: `DATABASE_URL`, `JWT_SECRET` (≥32), `ADMIN_PASSWORD`, `BACKUP_PASSPHRASE`. Opcionales: `ANTHROPIC_API_KEY`, `LIDERBOT_MODEL`, `WHATSAPP_*`, `VAPID_*`, `GEOCERCA_METROS` (80), `LOGIN_RATE_LIMIT` (10/min), `SEED_DEMO`, `DEMO_PASSWORD`.

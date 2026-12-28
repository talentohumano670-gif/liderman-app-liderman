# Checklist de seguridad (proforma §7)

Estado: ✅ implementado y probado · 🟡 parcial / depende de infraestructura · ⬜ requiere insumo del cliente

## ISO/IEC 27001 (Anexo A)
| Control | Estado | Implementación |
|---|---|---|
| Control de acceso A.5.15–A.8.5 | ✅ | Perfiles (Administrador, Coordinador, Supervisor, Líder Zonal, Agente, usuarios cliente de solo consulta), menú por permisos, autorización en cada endpoint, segregación de unidades del líder zonal, cierre remoto de sesiones, expiración de tokens (15 min) |
| Criptografía A.8.24 | ✅/🟡 | Argon2id; refresh tokens solo como hash; respaldos AES-256; TLS 1.3 lo pone el proxy del VPS (🟡). Cifrado en reposo del disco: opción del proveedor del VPS |
| Registro y monitoreo A.8.15–16 | ✅ | `audit_log` inmutable (trigger). **Alertas de seguridad** (Log Auditoría del SOC + notificación push + WhatsApp al administrador): cuenta bloqueada, posible robo de sesión, administrador desde dispositivo nuevo, ráfagas de intentos fallidos por IP, código 2FA incorrecto, 2FA desactivado, archivos rechazados, accesos sin permiso repetidos |
| Vulnerabilidades y cambios A.8.8/A.8.32 | ✅ | Flujo *Seguridad* en GitHub Actions: `npm audit` (falla con vulnerabilidades altas), pruebas del servidor y análisis CodeQL en cada cambio y cada lunes; Dependabot propone actualizaciones de librerías, acciones e imagen Docker. Librería `xlsx` (vulnerable, sin soporte) reemplazada por ExcelJS: **0 vulnerabilidades conocidas** |
| Respaldo A.8.13–14 | ✅ | `scripts/backup.sh` diario cifrado AES-256 con prueba de descifrado, retención 30 días, `restore.sh` probado, **copia fuera del servidor** en almacenamiento S3 compatible (activar con `BACKUP_S3_*`; recomendado bucket con versionado/bloqueo de objetos contra ransomware) |
| Datos personales A.5.34 / LOPDP | 🟡 | Leyenda de confidencialidad en reportes y QR; minimización. Falta texto de consentimiento aprobado por el área legal (⬜) |

## OWASP Top 10 Web
| Riesgo | Estado | Medida |
|---|---|---|
| A01 Control de acceso | ✅ | `requireAdmin`, filtros por usuario/unidad, denegación por defecto; pruebas automáticas |
| A02 Configuración | ✅ | CSP, HSTS, X-Frame-Options/`frame-ancestors 'none'`, nosniff, CORS restringido, contenedor con usuario `node` |
| A03 Cadena de suministro | 🟡 | Lockfiles; imágenes oficiales `node:22-slim`, `postgres:16` |
| A04 Criptografía | ✅ | Argon2id, JWT corto + refresh rotativo, sin datos sensibles en URL (excepto token SSE de 15 min) |
| A05 Inyección | ✅ | Consultas parametrizadas (pg), validación Zod, escape en reportes impresos. **Archivos**: toda imagen se verifica por su contenido (firma JPEG/PNG/WebP/GIF), máx. 1,5 MB; SVG, HTML, ejecutables o documentos disfrazados de imagen se rechazan y generan alerta. La web recomprime las fotos (elimina contenido oculto y metadatos GPS/EXIF) |
| A06 Diseño inseguro | ✅ | Límite global de 600 solicitudes/min por IP en la API (`RATE_LIMIT_PER_MIN`) más límites estrictos en login, códigos con expiración y un solo uso, confirmación en pánico y cierres |
| A07 Autenticación | ✅ | Bloqueo progresivo, política de contraseñas, sesiones invalidadas al cambiar clave. 2FA para administradores: pendiente (⬜ elegir método: app TOTP) |
| A08 Integridad | ✅ | Validación de esquema en la sincronización offline, idempotencia por uuid |
| A09 Registro | ✅ | Auditoría centralizada sin contraseñas |
| A10 Excepciones | ✅ | Errores sin trazas al usuario, reintentos, degradación segura si falla IA/GPS/sync |

## OWASP Mobile Top 10
| Riesgo | Estado | Medida |
|---|---|---|
| M1 Credenciales | ✅ | Sin credenciales reales embebidas (solo cuentas de demostración públicas para modo demo) |
| M3 Autenticación | ✅ | Autorización en servidor, sesión por dispositivo revocable |
| M4 Validación | ✅ | QR/NFC validados en app y servidor; fotos comprimidas (máx. 960 px) |
| M5 Comunicación | 🟡 | Solo HTTPS en producción; certificate pinning requiere app nativa |
| M6 Privacidad | ✅ | Permisos de cámara/ubicación al usarlos; GPS solo con sesión abierta |
| M7 Protección binaria | ⬜ | Ofuscación y detección root requieren build de producción firmado |
| M9 Almacenamiento | 🟡 | Datos offline en IndexedDB del navegador/app; cifrado tipo SQLCipher requiere app nativa |

## Endurecimiento de la app Android
| Medida | Estado |
|---|---|
| Respaldo del sistema deshabilitado para los datos de la app (`allowBackup=false`) | ✅ |
| Tráfico sin cifrar prohibido (`usesCleartextTraffic=false`, sin contenido mixto) | ✅ |
| Depuración remota del WebView deshabilitada | ✅ |
| Al cerrar sesión se borran la sesión y los datos descargados; solo quedan los registros pendientes de sincronizar | ✅ |

## Recomendaciones operativas (las ejecuta el responsable de TI)
1. Activar la verificación en dos pasos para todos los administradores (`REQUIRE_ADMIN_2FA=true`).
2. Activar la copia externa de respaldos y probar una restauración cada mes.
3. Revisar el Log Auditoría (alertas de Seguridad) a diario; revisar los pull requests de Dependabot cada semana.
4. Mantener el servidor con actualizaciones automáticas del sistema operativo y solo los puertos 80/443 abiertos.
5. Usar contraseñas únicas y largas; no compartir usuarios; desactivar de inmediato a quien deje la empresa.
6. Rotar las claves (`JWT_SECRET`, `ANTHROPIC_API_KEY`, WhatsApp, S3) si se sospecha una filtración.

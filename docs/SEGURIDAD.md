# Checklist de seguridad (proforma §7)

Estado: ✅ implementado y probado · 🟡 parcial / depende de infraestructura · ⬜ requiere insumo del cliente

## ISO/IEC 27001 (Anexo A)
| Control | Estado | Implementación |
|---|---|---|
| Control de acceso A.5.15–A.8.5 | ✅ | Perfiles (Administrador, Coordinador, Supervisor, Líder Zonal, Agente, usuarios cliente de solo consulta), menú por permisos, autorización en cada endpoint, segregación de unidades del líder zonal, cierre remoto de sesiones, expiración de tokens (15 min) |
| Criptografía A.8.24 | ✅/🟡 | Argon2id; refresh tokens solo como hash; respaldos AES-256; TLS 1.3 lo pone el proxy del VPS (🟡). Cifrado en reposo del disco: opción del proveedor del VPS |
| Registro y monitoreo A.8.15–16 | ✅ | `audit_log` inmutable (trigger), login fallido/bloqueado, reuso de token, cierres remotos |
| Vulnerabilidades y cambios A.8.8/A.8.32 | 🟡 | CI en GitHub Actions; versiones fijadas en lockfiles. Agregar `npm audit` al pipeline (recomendado) |
| Respaldo A.8.13–14 | ✅ | `scripts/backup.sh` diario cifrado con prueba de descifrado, retención 30 días, `restore.sh` probado |
| Datos personales A.5.34 / LOPDP | 🟡 | Leyenda de confidencialidad en reportes y QR; minimización. Falta texto de consentimiento aprobado por el área legal (⬜) |

## OWASP Top 10 Web
| Riesgo | Estado | Medida |
|---|---|---|
| A01 Control de acceso | ✅ | `requireAdmin`, filtros por usuario/unidad, denegación por defecto; pruebas automáticas |
| A02 Configuración | ✅ | CSP, HSTS, X-Frame-Options/`frame-ancestors 'none'`, nosniff, CORS restringido, contenedor con usuario `node` |
| A03 Cadena de suministro | 🟡 | Lockfiles; imágenes oficiales `node:22-slim`, `postgres:16` |
| A04 Criptografía | ✅ | Argon2id, JWT corto + refresh rotativo, sin datos sensibles en URL (excepto token SSE de 15 min) |
| A05 Inyección | ✅ | Consultas parametrizadas (pg), validación Zod, escape en reportes impresos |
| A06 Diseño inseguro | ✅ | Límites de tasa, códigos con expiración y un solo uso, confirmación en pánico y cierres |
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

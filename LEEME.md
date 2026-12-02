# App Liderman — SOC web + app celular + servidor

| Carpeta | Qué es |
|---|---|
| `soc-dashboard/` | SOC web (React + Vite + TypeScript, `index.html`) y app celular instalable (`app.html`, PWA). `android/` es el proyecto Android (Capacitor) que genera el APK. |
| `server/` | API (Node + Fastify) y base de datos PostgreSQL: usuarios, colecciones del SOC, sincronización sin conexión, GPS, códigos de traslado, Liderbot (WhatsApp) y eventos en vivo. |
| `project/`, `chats/` | Diseño original de Claude Design (referencia). |

## Cómo funciona
- **Celular → SOC:** cada registro del agente (visitas, vehículos, empleados, asistencia con selfie, incidencias, rondas por QR, consignas, pánico) se guarda primero en el celular y se envía al servidor cuando hay cobertura. Cada registro lleva un identificador único, así que nunca se duplica ni se pierde, y conserva la hora real en que se tomó. El SOC lo recibe en vivo en Biblioteca Digital y en el Command Center.
- **SOC → celular:** clientes, unidades, puntos de ronda, catálogo de incidencias, horarios, eventos y colaboradores se descargan al celular y quedan disponibles sin conexión.
- **Permisos:** solo el Administrador modifica el SOC. Los demás usuarios del SOC ven únicamente los módulos que se les asignaron en Róster Operativo, en modo consulta. Solo el Líder Zonal cierra incidencias. Los agentes ingresan únicamente desde la app celular.

## Acceso de demostración (sin servidor)
- SOC web: https://talentohumano670-gif.github.io/liderman-app-liderman/
- App celular: https://talentohumano670-gif.github.io/liderman-app-liderman/app.html, o el APK de *Releases*

| Dónde | Usuario | Contraseña | Perfil |
|---|---|---|---|
| SOC web | `hflores` | `Liderman2026` | Administrador |
| App celular | `lcardenas` | `Liderman2026` | Agente |
| App celular | `jsalas` | `Liderman2026` | Líder Zonal |

En demostración cada navegador o celular guarda sus propios datos y no se comunican entre sí. Con el servidor publicado, los mismos usuarios demo existen en la base (`SEED_DEMO=true`, `DEMO_PASSWORD`) y el administrador es `ADMIN_USER` / `ADMIN_PASSWORD`. Cambie estas contraseñas antes de operar.

## Arranque rápido con Docker (servidor propio o nube)
```bash
cp server/.env.example .env      # edite: DB_PASSWORD, JWT_SECRET, ADMIN_PASSWORD
docker compose up -d --build
```
- SOC: `https://SU-DOMINIO/`
- App celular: `https://SU-DOMINIO/app.html` (en iPhone: Safari → Compartir → *Agregar a pantalla de inicio*; en Android: Chrome → *Instalar app*)

Se necesita **HTTPS** para que el celular permita la cámara y el GPS. Ponga el servidor detrás de un proxy con certificado (Caddy, Nginx + Let's Encrypt o el balanceador de su proveedor).

Usuarios iniciales: el administrador (`ADMIN_USER` / `ADMIN_PASSWORD`). Con `SEED_DEMO=true` también se crean los datos y usuarios de demostración del diseño, con contraseña `DEMO_PASSWORD`: `lcardenas` (agente), `jsalas` (líder zonal), `abravo` (supervisor) y `mparedes.cisco` (cliente). En producción use `SEED_DEMO=false` en una base nueva.

## APK Android
El flujo `.github/workflows/android-apk.yml` compila el APK en cada push y lo publica en **Releases** del repositorio.
- Instalación: descargue `App-Liderman.apk` en el celular, ábralo y permita *Instalar apps de origen desconocido*.
- En el login, el **engranaje** permite poner la URL del servidor (por ejemplo `https://soc.liderman.com.ec`). Sin servidor, la app funciona en demostración con los usuarios de la tabla de arriba.
- El APK está firmado con clave de depuración, sirve para pruebas e instalación directa. Para publicarlo en Google Play hace falta una clave de firma propia y una cuenta de desarrollador.
- Para compilarlo en una PC: `cd soc-dashboard && npm ci && npm run apk:sync && cd android && ./gradlew assembleDebug` (requiere Android Studio / SDK).

**iPhone:** Apple no permite instalar APK. La app se instala como PWA desde Safari (ver arriba). Una app para la App Store requiere una cuenta Apple Developer y una Mac.

## Liderbot (WhatsApp Business)
1. Cree una app en Meta for Developers con el producto WhatsApp y registre el número.
2. Complete `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN` en `.env`.
3. Configure el webhook en Meta: `https://SU-DOMINIO/api/liderbot/webhook` con el mismo verify token y suscríbase a `messages`.

Liderbot responde solo dentro de los horarios configurados en el SOC. Puede generar códigos de traslado de 20 minutos y cerrar turnos. Lo que no puede resolver lo escala por WhatsApp al número del administrador y lo marca como *No Atendido* en el Resumen de Atención. Las llamadas telefónicas automáticas requieren un proveedor de telefonía (por ejemplo Twilio), que no está incluido.

## Desarrollo
```bash
# Base de datos local
createdb liderman
cd server && npm ci && cp .env.example .env   # edite valores
npm run dev                                    # API en :8080
cd ../soc-dashboard && npm ci && npm run dev   # SOC en :5173 (/ y /app.html), redirige /api al :8080
cd ../server && TEST_DATABASE_URL=postgres://.../liderman_test npm test   # 11 pruebas de la API
```
Sin servidor, el SOC web y la app celular funcionan en **modo demostración** con los datos del diseño.

## Límites conocidos
- En iPhone el GPS se registra mientras la app está abierta: iOS pausa la ubicación de las apps web en segundo plano.
- El Excel de Asistencia Agentes no incrusta las fotos (aparecen en el PDF).

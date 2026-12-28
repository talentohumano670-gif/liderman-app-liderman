-- App Liderman — esquema PostgreSQL. Idempotente: se puede ejecutar en cada arranque.

CREATE TABLE IF NOT EXISTS usuarios (
  id            SERIAL PRIMARY KEY,
  username      TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  nombres       TEXT NOT NULL,
  tipo          TEXT NOT NULL DEFAULT 'liderman' CHECK (tipo IN ('liderman', 'cliente')),
  perfil        TEXT NOT NULL,
  cedula        TEXT,
  correo        TEXT,
  telefono      TEXT,
  foto          TEXT,
  permisos      JSONB NOT NULL DEFAULT '[]',
  activo        BOOLEAN NOT NULL DEFAULT TRUE,
  extra         JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Colecciones operativas del SOC (clientes, catálogos, bitácoras proyectadas, horarios...).
-- `version` permite control de concurrencia optimista entre el SOC y la app móvil.
CREATE TABLE IF NOT EXISTS soc_state (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  version    INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Registro crudo e inmutable de todo lo que envían los celulares (idempotente por client_uuid).
CREATE TABLE IF NOT EXISTS registros (
  id          BIGSERIAL PRIMARY KEY,
  client_uuid UUID NOT NULL,
  action      TEXT NOT NULL,
  tipo        TEXT NOT NULL,
  usuario_id  INT REFERENCES usuarios(id),
  data        JSONB NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (client_uuid, action)
);
CREATE INDEX IF NOT EXISTS registros_tipo_idx ON registros (tipo, captured_at DESC);

CREATE TABLE IF NOT EXISTS gps_posiciones (
  id          BIGSERIAL PRIMARY KEY,
  client_uuid UUID UNIQUE,
  usuario_id  INT NOT NULL REFERENCES usuarios(id),
  lat         DOUBLE PRECISION NOT NULL,
  lng         DOUBLE PRECISION NOT NULL,
  accuracy    REAL,
  recorded_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS gps_user_time_idx ON gps_posiciones (usuario_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS transfer_codes (
  code         TEXT PRIMARY KEY,
  cliente_id   INT NOT NULL,
  unidad_id    INT NOT NULL,
  generado_por TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  used_at      TIMESTAMPTZ,
  used_by      INT REFERENCES usuarios(id)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id      BIGSERIAL PRIMARY KEY,
  at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  usuario TEXT,
  accion  TEXT NOT NULL,
  detalle JSONB NOT NULL DEFAULT '{}'
);

-- Sesión de la app celular: activo al iniciar sesión, inactivo al cerrarla (Radar Operativo).
CREATE TABLE IF NOT EXISTS presencia (
  usuario_id INT PRIMARY KEY REFERENCES usuarios(id),
  activo     BOOLEAN NOT NULL,
  desde      TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seguridad: bloqueo por intentos fallidos y cambio de clave (invalida sesiones).
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS failed_attempts INT NOT NULL DEFAULT 0;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Sesiones por dispositivo: token de acceso corto + refresh token rotativo (guardado como hash).
CREATE TABLE IF NOT EXISTS sesiones (
  id           UUID PRIMARY KEY,
  usuario_id   INT NOT NULL REFERENCES usuarios(id),
  device_id    TEXT,
  device_label TEXT,
  canal        TEXT NOT NULL DEFAULT 'web',
  refresh_hash TEXT NOT NULL,
  prev_hash    TEXT,
  ip           TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used    TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  revoked_at   TIMESTAMPTZ,
  revoked_by   TEXT
);
CREATE INDEX IF NOT EXISTS sesiones_user_idx ON sesiones (usuario_id) WHERE revoked_at IS NULL;

-- Log de auditoría inmutable: no se permite modificar ni borrar registros.
CREATE OR REPLACE FUNCTION audit_log_inmutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log es inmutable';
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS audit_log_no_update ON audit_log;
CREATE TRIGGER audit_log_no_update BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_inmutable();

-- Notificaciones push (Web Push / VAPID) y secretos del servidor (no visibles por la API de estado).
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id SERIAL PRIMARY KEY, usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  endpoint TEXT UNIQUE NOT NULL, keys JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS server_secrets (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Verificación en dos pasos (TOTP) para administradores.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS totp_secret_enc TEXT;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS totp_recovery JSONB NOT NULL DEFAULT '[]';
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS totp_last_step BIGINT;

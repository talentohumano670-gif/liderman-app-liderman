/** Runtime configuration from environment variables. */
const env = process.env;

export const config = {
  port: Number(env.PORT || 8080),
  host: env.HOST || '0.0.0.0',
  databaseUrl: env.DATABASE_URL || 'postgres://liderman:liderman@localhost:5432/liderman',
  jwtSecret: env.JWT_SECRET || '',
  /** Initial administrator, created on first start only. */
  adminUser: env.ADMIN_USER || 'admin',
  adminPassword: env.ADMIN_PASSWORD || '',
  /** Load the design's demo data (clients, logs, demo agents) on first start. */
  seedDemo: (env.SEED_DEMO || 'true') === 'true',
  demoPassword: env.DEMO_PASSWORD || 'Liderman2026',
  /** Built frontend to serve (soc-dashboard/dist). */
  staticDir: env.STATIC_DIR || '',
  corsOrigin: env.CORS_ORIGIN || '',
  transferCodeMinutes: 20,
  whatsapp: {
    verifyToken: env.WHATSAPP_VERIFY_TOKEN || '',
    token: env.WHATSAPP_TOKEN || '',
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || '',
  },
};

export function assertProductionConfig() {
  const missing: string[] = [];
  if (!config.jwtSecret || config.jwtSecret.length < 32) missing.push('JWT_SECRET (mínimo 32 caracteres)');
  if (!config.adminPassword || config.adminPassword.length < 8) missing.push('ADMIN_PASSWORD (mínimo 8 caracteres)');
  if (missing.length) throw new Error(`Configuración incompleta: ${missing.join(', ')}`);
}

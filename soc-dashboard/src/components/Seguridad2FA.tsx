import { useEffect, useState } from 'react';
import { api } from '../shared/api';
import { Modal, btnPrimary, btnGhost, label } from './ui';
import { QrImage } from './QrModal';
import { downloadBlob } from '../lib/files';
import { C } from '../lib/theme';

interface Status { enabled: boolean; pendingSetup: boolean; recoveryLeft: number; required: boolean }
const field = { width: '100%', padding: '9px 10px', background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 13, boxSizing: 'border-box' as const, marginBottom: 12 };

/**
 * Verificación en dos pasos (TOTP) for the signed-in administrator: set up with Google/Microsoft
 * Authenticator (QR or manual key), confirm with a code, keep 8 recovery codes; disable with password + code.
 */
export default function Seguridad2FA({ onClose, onChange }: { onClose: () => void; onChange?: (enabled: boolean) => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [disabling, setDisabling] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api<Status>('/auth/2fa/status').then(setStatus).catch(e => setError((e as Error).message));
  useEffect(() => { load(); }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const startSetup = () => run(async () => { setSetup(await api('/auth/2fa/setup', { body: {} })); setCode(''); });
  const enable = () => run(async () => {
    const r = await api<{ recoveryCodes: string[] }>('/auth/2fa/enable', { body: { code } });
    setRecovery(r.recoveryCodes); setSetup(null); setCode(''); onChange?.(true); await load();
  });
  const disable = () => run(async () => {
    await api('/auth/2fa/disable', { body: { password, code } });
    setDisabling(false); setPassword(''); setCode(''); onChange?.(false); await load();
  });
  const downloadCodes = () => downloadBlob(new Blob([
    `App Liderman — códigos de recuperación (verificación en dos pasos)\nGenerados: ${new Date().toLocaleString('es-EC')}\nCada código sirve una sola vez. Guárdelos en un lugar seguro.\n\n${(recovery || []).join('\n')}\n`,
  ], { type: 'text/plain;charset=utf-8' }), 'app-liderman-codigos-recuperacion.txt');

  return (
    <Modal title="Verificación en dos pasos" icon="ri-shield-keyhole-line" width={440} onClose={onClose}>
      {!status && !error && <div style={{ fontSize: 12, color: C.soft }}>Cargando…</div>}

      {recovery && (
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.success, marginBottom: 8 }}><i className="ri-checkbox-circle-fill" style={{ marginRight: 6 }} />Verificación en dos pasos activada</div>
          <div style={{ fontSize: 12, color: C.text, marginBottom: 10 }}>Guarde estos <strong>códigos de recuperación</strong>. Si pierde el celular, cada uno le permite ingresar <strong>una sola vez</strong>. No se volverán a mostrar.</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontFamily: 'monospace', fontSize: 13, background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: 12, marginBottom: 12 }}>
            {recovery.map(c => <span key={c}>{c}</span>)}
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={downloadCodes} style={btnGhost}><i className="ri-download-2-line" style={{ marginRight: 4 }} />Descargar</button>
            <button onClick={() => setRecovery(null)} style={btnPrimary}>Ya los guardé</button>
          </div>
        </div>
      )}

      {status && !recovery && !setup && !disabling && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 12, marginBottom: 14 }}>
            <i className={status.enabled ? 'ri-shield-check-fill' : 'ri-shield-line'} style={{ fontSize: 26, color: status.enabled ? C.success : C.warning }} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{status.enabled ? 'Activa' : 'Desactivada'}</div>
              <div style={{ fontSize: 11, color: C.soft }}>{status.enabled ? `Al ingresar se pide un código del celular. Códigos de recuperación disponibles: ${status.recoveryLeft}` : 'Hoy basta la contraseña. Con dos pasos, un ladrón de contraseñas no puede entrar sin su celular.'}</div>
            </div>
          </div>
          {status.required && !status.enabled && <div style={{ fontSize: 11.5, color: C.warning, marginBottom: 12 }}><i className="ri-error-warning-line" style={{ marginRight: 4 }} />La política de la empresa exige activarla para los administradores.</div>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            {status.enabled
              ? <button onClick={() => { setDisabling(true); setCode(''); setPassword(''); setError(''); }} style={{ ...btnGhost, color: C.danger, borderColor: C.danger }}>Desactivar</button>
              : <button onClick={startSetup} disabled={busy} style={btnPrimary}><i className="ri-qr-code-line" style={{ marginRight: 4 }} />Activar</button>}
          </div>
        </div>
      )}

      {setup && (
        <div>
          <div style={{ fontSize: 12, color: C.text, marginBottom: 10, lineHeight: 1.5 }}>
            1. Instale <strong>Google Authenticator</strong> o <strong>Microsoft Authenticator</strong> en su celular.<br />
            2. Escanee este código QR desde la aplicación.<br />
            3. Escriba el código de 6 dígitos que aparece para confirmar.
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <div style={{ background: '#fff', borderRadius: 8, padding: 10 }}><QrImage data={setup.otpauthUrl} size={170} /></div>
          </div>
          <div style={{ fontSize: 10.5, color: C.soft, textAlign: 'center', marginBottom: 12 }}>¿No puede escanear? Clave manual:<br /><span style={{ fontFamily: 'monospace', fontSize: 12, color: C.text, wordBreak: 'break-all', userSelect: 'all' }}>{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</span></div>
          <label style={label}>Código de 6 dígitos</label>
          <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" style={{ ...field, letterSpacing: 4, textAlign: 'center' }} />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={() => setSetup(null)} style={btnGhost}>Cancelar</button>
            <button onClick={enable} disabled={busy || code.length !== 6} style={{ ...btnPrimary, opacity: busy || code.length !== 6 ? 0.6 : 1 }}>Confirmar y activar</button>
          </div>
        </div>
      )}

      {disabling && (
        <div>
          <div style={{ fontSize: 12, color: C.text, marginBottom: 10 }}>Para desactivarla confirme su contraseña y un código actual de la aplicación. Se notificará a los administradores.</div>
          <label style={label}>Contraseña</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" style={field} />
          <label style={label}>Código de 6 dígitos</label>
          <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" style={{ ...field, letterSpacing: 4, textAlign: 'center' }} />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={() => setDisabling(false)} style={btnGhost}>Cancelar</button>
            <button onClick={disable} disabled={busy || !password || code.length !== 6} style={{ ...btnPrimary, background: C.danger, opacity: busy || !password || code.length !== 6 ? 0.6 : 1 }}>Desactivar</button>
          </div>
        </div>
      )}

      {error && <div role="alert" style={{ color: C.danger, fontSize: 12, marginTop: 10 }}>{error}</div>}
    </Modal>
  );
}

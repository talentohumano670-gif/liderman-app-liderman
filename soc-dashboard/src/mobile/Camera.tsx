/**
 * Live camera only (requirement: photos must be taken at that moment, never picked from the gallery).
 * `CameraCapture` returns a compressed JPEG data URL; `QrScanner` decodes QR codes with jsQR.
 */
import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { C } from '../lib/theme';

function useCameraStream(facingMode: 'user' | 'environment') {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode, width: { ideal: 1280 } }, audio: false });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => {}); }
      } catch (e) {
        setError((e as Error).name === 'NotAllowedError' ? 'Permiso de cámara denegado. Habilítelo en la configuración del navegador.' : 'No se pudo abrir la cámara (requiere HTTPS).');
      }
    })();
    return () => { cancelled = true; stream?.getTracks().forEach(t => t.stop()); };
  }, [facingMode]);
  return { videoRef, error };
}

const overlay: React.CSSProperties = { position: 'fixed', inset: 0, background: '#000', zIndex: 300, display: 'flex', flexDirection: 'column', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' };

export function CameraCapture({ facing = 'environment', title = 'Tomar foto', onCapture, onClose }: { facing?: 'user' | 'environment'; title?: string; onCapture: (dataUrl: string) => void; onClose: () => void }) {
  const [mode, setMode] = useState(facing);
  const { videoRef, error } = useCameraStream(mode);
  const shoot = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const scale = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(v.videoWidth * scale); canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext('2d')!;
    if (mode === 'user') { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Timestamp watermark: evidence of when the photo was taken.
    ctx.font = `${Math.round(canvas.width / 30)}px sans-serif`; ctx.fillStyle = 'rgba(0,0,0,.5)';
    const stamp = new Date().toLocaleString('es-EC', { timeZone: 'America/Guayaquil' });
    ctx.fillRect(0, canvas.height - canvas.width / 18, canvas.width, canvas.width / 18);
    ctx.fillStyle = '#fff'; ctx.fillText(`App Liderman · ${stamp}`, 10, canvas.height - canvas.width / 60);
    onCapture(canvas.toDataURL('image/jpeg', 0.7));
  };
  return (
    <div style={overlay}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', color: '#fff' }}>
        <i className="ri-close-line" onClick={onClose} style={{ fontSize: 24, cursor: 'pointer' }} aria-label="Cerrar" />
        <span style={{ fontSize: 14, fontWeight: 700 }}>{title}</span>
        <i className="ri-camera-switch-line" onClick={() => setMode(m => (m === 'user' ? 'environment' : 'user'))} style={{ fontSize: 22, cursor: 'pointer' }} aria-label="Cambiar cámara" />
      </div>
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', transform: mode === 'user' ? 'scaleX(-1)' : undefined }} />
        {error && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', color: '#fff', fontSize: 13 }}>{error}</div>}
      </div>
      <div style={{ padding: 24, display: 'flex', justifyContent: 'center' }}>
        <button onClick={shoot} disabled={!!error} aria-label="Capturar" style={{ width: 72, height: 72, borderRadius: '50%', border: '4px solid #fff', background: C.primary, cursor: 'pointer' }} />
      </div>
    </div>
  );
}

export function QrScanner({ title = 'Escanear código QR', onResult, onClose }: { title?: string; onResult: (text: string) => void; onClose: () => void }) {
  const { videoRef, error } = useCameraStream('environment');
  const done = useRef(false);
  useEffect(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v && v.readyState >= 2 && v.videoWidth && !done.current) {
        const scale = Math.min(1, 640 / v.videoWidth);
        canvas.width = v.videoWidth * scale; canvas.height = v.videoHeight * scale;
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
        if (code?.data) { done.current = true; navigator.vibrate?.(80); onResult(code.data); return; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [videoRef, onResult]);
  return (
    <div style={overlay}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', color: '#fff' }}>
        <i className="ri-close-line" onClick={onClose} style={{ fontSize: 24, cursor: 'pointer' }} aria-label="Cerrar" />
        <span style={{ fontSize: 14, fontWeight: 700 }}>{title}</span>
        <span style={{ width: 24 }} />
      </div>
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        <div style={{ position: 'absolute', top: '50%', left: '50%', width: 230, height: 230, transform: 'translate(-50%,-50%)', border: `3px solid ${C.success}`, borderRadius: 18, boxShadow: '0 0 0 2000px rgba(0,0,0,.45)' }} />
        {error && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', color: '#fff', fontSize: 13 }}>{error}</div>}
      </div>
      <div style={{ padding: 18, textAlign: 'center', color: '#fff', fontSize: 12 }}>Apunte la cámara al código QR</div>
    </div>
  );
}

/** Parse the QR payloads generated by the SOC (see Clientes/B_shared and Departamentos). */
export function parseQr(text: string): { kind: 'unidad' | 'zonal' | 'punto' | 'colaborador' | 'vehiculo' | 'otro'; parts: string[]; raw: string } {
  if (text.startsWith('UNIDAD:')) return { kind: 'unidad', parts: text.slice(7).split(':'), raw: text };
  if (text.startsWith('ZONAL:')) return { kind: 'zonal', parts: text.slice(6).split(':'), raw: text };
  if (text.startsWith('PUNTO|')) return { kind: 'punto', parts: text.slice(6).split('|'), raw: text };
  if (/^(COLAB|COLABORADOR)[:|]/.test(text)) return { kind: 'colaborador', parts: text.split(/[:|]/).slice(1), raw: text };
  if (/^(VEH|VEHICULO)[:|]/.test(text)) return { kind: 'vehiculo', parts: text.split(/[:|]/).slice(1), raw: text };
  return { kind: 'otro', parts: [text], raw: text };
}

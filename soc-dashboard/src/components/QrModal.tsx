import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useApp } from '../store/AppStore';
import { downloadBlob } from '../lib/files';
import { C } from '../lib/theme';

export interface QrSpec {
  title: string;
  subtitle?: string;
  code: string;
  tipoLabel?: string;
  /** Payload encoded in the QR. */
  data: string;
  clienteNombre?: string;
  unidadNombre?: string;
  zona?: string;
  scanLabel?: string;
}

const FOOTER = 'Información confidencial, propiedad de Asevig Liderman Cia. Ltda.';

/** Hook for modules: `openQr({...})` shows the global QR modal. */
export function useQr() {
  const { setState } = useApp();
  return (spec: QrSpec) => setState({ qrModalOpen: true, qrModal: spec });
}

/** Render a QR payload to a PNG data URL (generated locally, nothing leaves the browser). */
export const qrDataUrl = (data: string, size = 180) =>
  QRCode.toDataURL(data, { width: size, margin: 1, color: { dark: '#0F192D', light: '#FFFFFF' } });

/** QR image element for inline use. */
export function QrImage({ data, size = 180 }: { data: string; size?: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => { let alive = true; qrDataUrl(data, size).then(u => alive && setSrc(u)); return () => { alive = false; }; }, [data, size]);
  return src ? <img src={src} width={size} height={size} style={{ display: 'block' }} alt="Código QR" /> : <div style={{ width: size, height: size }} />;
}

/** Build the downloadable labelled QR card (client name, scan label, unit, zone, confidentiality footer). */
export async function buildQrCard(m: QrSpec): Promise<string> {
  const qrSize = 180, pad = 24, lineH = 24;
  const img = new Image();
  img.src = await qrDataUrl(m.data, qrSize);
  await img.decode();
  const lines = [
    ...(m.clienteNombre ? [{ text: m.clienteNombre, font: '700 18px sans-serif' }] : [{ text: m.title, font: '700 18px sans-serif' }]),
    ...(m.scanLabel ? [{ text: m.scanLabel, font: '13px sans-serif' }] : m.subtitle ? [{ text: m.subtitle, font: '12px sans-serif' }] : []),
    ...(m.unidadNombre ? [{ text: m.unidadNombre, font: '700 15px sans-serif' }] : []),
    ...(m.zona ? [{ text: `Zona: ${m.zona}`, font: '13px sans-serif' }] : []),
  ];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = '9px sans-serif';
  canvas.width = Math.max(qrSize + pad * 2, Math.ceil(ctx.measureText(FOOTER).width) + pad * 2);
  canvas.height = qrSize + pad * 2 + lines.length * lineH + 12 + lineH;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = C.bg;
  let y = pad + 6;
  for (const l of lines) { ctx.font = l.font; ctx.fillText(l.text, canvas.width / 2, y); y += lineH; }
  ctx.drawImage(img, (canvas.width - qrSize) / 2, y, qrSize, qrSize);
  ctx.font = '9px sans-serif';
  ctx.fillStyle = '#3C2C85';
  ctx.fillText(FOOTER, canvas.width / 2, y + qrSize + 18);
  return canvas.toDataURL('image/png');
}

/** Global QR dialog, driven by `state.qrModalOpen` / `state.qrModal`. */
export function QrModal() {
  const { state, setState } = useApp();
  if (!state.qrModalOpen || !state.qrModal) return null;
  const m = state.qrModal as QrSpec;
  const close = () => setState({ qrModalOpen: false });
  const download = async () => downloadBlob(await buildQrCard(m), `QR-${m.code}.png`);
  return (
    <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 22, width: 320, textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h4 style={{ margin: 0, fontSize: 14 }}>{m.title}</h4>
          <i className="ri-close-line" onClick={close} style={{ cursor: 'pointer', color: C.soft, fontSize: 18 }} />
        </div>
        <div style={{ background: '#fff', borderRadius: 8, padding: 14, display: 'inline-block' }}><QrImage data={m.data} /></div>
        <div style={{ marginTop: 12, fontSize: 13, fontWeight: 700 }}>{m.clienteNombre || m.subtitle}</div>
        {m.scanLabel && <div style={{ fontSize: 11, color: C.soft, marginTop: 2 }}>{m.scanLabel}</div>}
        {m.unidadNombre && <div style={{ fontSize: 12, fontWeight: 600, marginTop: 8 }}>{m.unidadNombre}</div>}
        {m.zona && <div style={{ fontSize: 11, color: C.soft, marginTop: 2 }}>Zona: {m.zona}</div>}
        {!m.clienteNombre && m.tipoLabel && <div style={{ fontSize: 10.5, color: C.soft, marginTop: 6 }}>{m.tipoLabel}</div>}
        <div style={{ fontSize: 10, color: C.soft, marginTop: 8 }}>Código: {m.code}</div>
        <div style={{ fontSize: 9.5, color: C.soft, marginTop: 10, borderTop: `1px solid ${C.border}`, paddingTop: 8 }}>{FOOTER}</div>
        <button onClick={download} style={{ marginTop: 14, width: '100%', padding: 9, border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
          <i className="ri-download-2-line" style={{ marginRight: 6 }} />Descargar QR
        </button>
      </div>
    </div>
  );
}

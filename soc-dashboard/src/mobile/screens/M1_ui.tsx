/** Shared building blocks for the mobile screens (styles ported from App Agente Móvil.dc.html). */
import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { C } from '../../lib/theme';
import { CameraCapture } from '../Camera';
import type { Json, OpAction, OpTipo } from '../store';

export const NAV_H = 68;
export const SAFE_BOTTOM = 'env(safe-area-inset-bottom, 0px)';

export const field: CSSProperties = { width: '100%', margin: '4px 0 10px', padding: '9px 10px', background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 16, boxSizing: 'border-box', fontFamily: 'inherit' };
export const lbl: CSSProperties = { fontSize: 11, color: C.soft, display: 'block' };
export const card: CSSProperties = { background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12, marginBottom: 10 };
export const empty: CSSProperties = { textAlign: 'center', padding: '30px 10px', color: C.dim, fontSize: 12 };
export const primaryBtn = (bg: string = C.primary, color = '#fff', disabled = false): CSSProperties => ({ width: '100%', padding: 12, border: 'none', borderRadius: 10, background: disabled ? C.border : bg, color, fontSize: 13, fontWeight: 700, cursor: disabled ? 'not-allowed' : 'pointer' });

export const badgeStyle = (color: string, size = 10): CSSProperties => ({ padding: '2px 8px', borderRadius: 6, fontSize: size, fontWeight: 700, background: `${color}26`, color, whiteSpace: 'nowrap' });
export function Badge({ color, children, size }: { color: string; children: ReactNode; size?: number }) {
  return <span style={badgeStyle(color, size)}>{children}</span>;
}
export const prioridadColor = (p: string) => (p === 'Alta' ? C.danger : p === 'Media' ? C.warning : C.success);

/** Sticky screen header with back arrow. */
export function ScreenHeader({ title, onBack, right, children }: { title: ReactNode; onBack: () => void; right?: ReactNode; children?: ReactNode }) {
  return (
    <div style={{ position: 'sticky', top: 0, background: C.bg, padding: 16, display: 'flex', alignItems: 'center', gap: 10, borderBottom: `1px solid ${C.border}`, zIndex: 5 }}>
      <i className="ri-arrow-left-line" onClick={onBack} role="button" aria-label="Volver" style={{ fontSize: 18, cursor: 'pointer', padding: 4, margin: -4 }} />
      {children}
      <div style={{ fontSize: 14, fontWeight: 700, flex: 1 }}>{title}</div>
      {right}
    </div>
  );
}

/** Floating "+" button placed above the bottom navigation. */
export function Fab({ onClick, color = C.primary, icon = 'ri-add-line', label }: { onClick: () => void; color?: string; icon?: string; label: string }) {
  return (
    <button onClick={onClick} aria-label={label} style={{ position: 'fixed', bottom: `calc(${NAV_H + 20}px + ${SAFE_BOTTOM})`, right: 20, width: 52, height: 52, borderRadius: '50%', background: color, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(0,0,0,.4)', cursor: 'pointer', zIndex: 20 }}>
      <i className={icon} style={{ fontSize: 24, color: '#fff' }} />
    </button>
  );
}

/** Full-screen form panel (covers the navigation). */
export function FormPanel({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: C.bg, zIndex: 200, overflowY: 'auto', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: SAFE_BOTTOM }}>
      <div style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 10, borderBottom: `1px solid ${C.border}`, position: 'sticky', top: 0, background: C.bg, zIndex: 2 }}>
        <i className="ri-close-line" onClick={onClose} role="button" aria-label="Cerrar" style={{ fontSize: 20, cursor: 'pointer' }} />
        <div style={{ fontSize: 14, fontWeight: 700 }}>{title}</div>
      </div>
      <div style={{ padding: 16 }}>{children}</div>
    </div>
  );
}

/** Centered dialog over a dim backdrop. */
export function Dialog({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 210, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: 18, boxSizing: 'border-box' }}>{children}</div>
    </div>
  );
}

/**
 * Photo slots that open the live camera (never the gallery). `value` holds data URLs.
 */
export function PhotoSlots({ value, onChange, count = 3, size = 64, facing = 'environment', title = 'Tomar foto' }: { value: string[]; onChange: (v: string[]) => void; count?: number; size?: number; facing?: 'user' | 'environment'; title?: string }) {
  const [slot, setSlot] = useState<number | null>(null);
  return (
    <>
      <div style={{ display: 'flex', gap: 6, margin: '6px 0 16px', flexWrap: 'wrap' }}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} role="button" aria-label={`Foto ${i + 1}`} onClick={() => setSlot(i)}
            style={{ width: size, height: size, borderRadius: 10, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.card, border: `1px dashed ${C.border}`, cursor: 'pointer', position: 'relative' }}>
            {value[i] ? <img src={value[i]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <i className="ri-camera-fill" style={{ fontSize: size > 70 ? 20 : 18, color: C.soft }} />}
            {value[i] && <i className="ri-close-circle-fill" onClick={e => { e.stopPropagation(); const n = [...value]; n.splice(i, 1); onChange(n); }} style={{ position: 'absolute', top: 2, right: 2, color: '#fff', fontSize: 16, textShadow: '0 0 4px #000' }} />}
          </div>
        ))}
      </div>
      {slot != null && (
        <CameraCapture facing={facing} title={title} onClose={() => setSlot(null)}
          onCapture={url => { const n = [...value]; n[Math.min(slot, n.length)] = url; onChange(n.slice(0, count)); setSlot(null); }} />
      )}
    </>
  );
}

export const horaLocal = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Guayaquil' }) : '');
export const fechaLocal = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Guayaquil' }) : '');

/** Loose name match: every word of the shorter name appears in the longer one ("Luis Cárdenas" ↔ "Cárdenas Izquierdo Luis Augusto"). */
export function sameName(a?: string, b?: string) {
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/).filter(Boolean);
  if (!a || !b) return false;
  const [x, y] = [norm(a), norm(b)].sort((p, q) => p.length - q.length);
  return x.length > 0 && x.every(w => y.includes(w));
}

export type Enqueue = (tipo: OpTipo, action: OpAction, data: Json, ref?: string) => string;
export interface ScreenProps { go: (screen: string) => void }

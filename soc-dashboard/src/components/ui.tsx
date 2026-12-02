import type { CSSProperties, ReactNode } from 'react';
import { C, tint } from '../lib/theme';

/** Shared primitives reproducing the prototype's repeated inline styles. */

export const card: CSSProperties = { background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 16 };
export const input: CSSProperties = { padding: '8px 10px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 12, boxSizing: 'border-box' };
export const label: CSSProperties = { fontSize: 11, color: C.soft, display: 'block', marginBottom: 4 };
export const btnPrimary: CSSProperties = { padding: '9px 16px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' };
export const btnGhost: CSSProperties = { padding: '9px 16px', border: `1px solid ${C.border}`, borderRadius: 8, background: 'transparent', color: C.soft, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' };
export const th: CSSProperties = { textAlign: 'left', padding: '8px 10px', color: C.soft, fontWeight: 600, borderBottom: `1px solid ${C.border}`, fontSize: 11, textTransform: 'uppercase' };
export const td: CSSProperties = { padding: '9px 10px' };

/** Page heading: icon + title, with optional right-side actions. */
export function PageHeader({ icon, iconColor = C.primary, title, children }: { icon: string; iconColor?: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
      <h4 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
        <i className={icon} style={{ color: iconColor }} />{title}
      </h4>
      {children && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>{children}</div>}
    </div>
  );
}

export function Badge({ text, color }: { text: ReactNode; color: string }) {
  return <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 600, background: tint(color), color, whiteSpace: 'nowrap' }}>{text}</span>;
}

/** Centered dialog over a dimmed backdrop (prototype modal pattern). */
export function Modal({ title, icon, onClose, width = 480, children, footer }: { title: ReactNode; icon?: string; onClose: () => void; width?: number; children: ReactNode; footer?: ReactNode }) {
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 22, width, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h4 style={{ margin: 0, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>{icon && <i className={icon} style={{ color: C.primary }} />}{title}</h4>
          <i className="ri-close-line" onClick={onClose} style={{ cursor: 'pointer', color: C.soft, fontSize: 18 }} />
        </div>
        {children}
        {footer && <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>{footer}</div>}
      </div>
    </div>
  );
}

/** Simple data table: header labels + rows of cells. */
export function Table({ columns, rows, fontSize = 13 }: { columns: ReactNode[]; rows: ReactNode[][]; fontSize?: number }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize }}>
      <thead><tr>{columns.map((c, i) => <th key={i} style={th}>{c}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => <tr key={i} style={{ borderBottom: `1px solid ${C.border}` }}>{r.map((c, j) => <td key={j} style={td}>{c}</td>)}</tr>)}
        {!rows.length && <tr><td colSpan={columns.length} style={{ ...td, color: C.soft, textAlign: 'center' }}>Sin registros</td></tr>}
      </tbody>
    </table>
  );
}

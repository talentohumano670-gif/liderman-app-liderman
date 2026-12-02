/** Shared pieces for the Líder Zonal screens (M2). */
import type { CSSProperties, ReactNode } from 'react';
import { C } from '../../lib/theme';
import { avatarUrl, initialsOf } from '../../lib/avatar';
import type { Bootstrap, Json } from '../store';

export const badge = (color: string, bg = `${color}26`): CSSProperties => ({ padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 700, background: bg, color, whiteSpace: 'nowrap' });
export const estadoAgenteBadge = (activo: boolean) => badge(activo ? C.success : C.soft, activo ? `${C.success}26` : `${C.border}80`);

export function ScreenHeader({ title, onBack, icon = 'ri-arrow-left-line' }: { title: ReactNode; onBack: () => void; icon?: string }) {
  return (
    <div style={{ position: 'sticky', top: 0, background: C.bg, padding: 16, display: 'flex', alignItems: 'center', gap: 10, borderBottom: `1px solid ${C.border}`, zIndex: 5 }}>
      <i className={icon} onClick={onBack} role="button" aria-label="Volver" style={{ fontSize: 20, cursor: 'pointer', padding: 4, margin: -4 }} />
      <div style={{ fontSize: 14, fontWeight: 700 }}>{title}</div>
    </div>
  );
}

/** Agent face (photo or initials avatar) with name and Activo / Turno Finalizado indicator. */
export function AgentFace({ nombres, foto, activo }: { nombres: string; foto?: string; activo: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, width: 72 }}>
      <img src={foto || avatarUrl(nombres)} alt={nombres} style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: `2px solid ${activo ? C.success : C.border}` }} />
      <div style={{ fontSize: 10, textAlign: 'center', lineHeight: 1.2 }}>{nombres}</div>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 9, color: activo ? C.success : C.soft }}>
        <span style={{ width: 7, height: 7, borderRadius: '50%', background: activo ? C.success : C.soft }} />{activo ? 'Activo' : 'Turno finalizado'}
      </span>
    </div>
  );
}

export function ClienteIcon({ nombre, logo, size = 44 }: { nombre: string; logo?: string; size?: number }) {
  return logo
    ? <img src={logo} alt={nombre} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', background: '#fff' }} />
    : <div style={{ width: size, height: size, borderRadius: '50%', background: C.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.32, fontWeight: 700 }}>{initialsOf(nombre)}</div>;
}

/** Counts for the leader's home cards. */
export function zonalCounts(boot: Bootstrap | null) {
  const zonal: Json[] = boot?.zonal || [];
  const unidades = zonal.flatMap(c => c.unidades || []);
  const agentes = new Set(unidades.flatMap((u: Json) => (u.agentes || []).map((a: Json) => a.id)));
  return { agentes: agentes.size, clientes: zonal.length, unidades: unidades.length };
}

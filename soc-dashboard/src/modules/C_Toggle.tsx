import { C } from '../lib/theme';

/** Pill switch used by Liderbot (main toggle 44×24, capability toggles 38×21). */
export function Toggle({ on, onClick, small = false, label }: { on: boolean; onClick: () => void; small?: boolean; label?: string }) {
  const w = small ? 38 : 44, h = small ? 21 : 24, k = small ? 17 : 20;
  return (
    <div role="switch" aria-checked={on} aria-label={label} tabIndex={0} onClick={onClick} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && onClick()}
      style={{ width: w, height: h, borderRadius: h / 2, position: 'relative', cursor: 'pointer', flexShrink: 0, background: on ? C.success : C.border, transition: 'background .2s' }}>
      <span style={{ position: 'absolute', top: 2, left: on ? w - k - 2 : 2, width: k, height: k, borderRadius: '50%', background: '#fff', transition: 'left .2s' }} />
    </div>
  );
}

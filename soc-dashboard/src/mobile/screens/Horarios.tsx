import { C } from '../../lib/theme';
import { codeColor } from '../../lib/constants';
import { useMobile } from '../store';
import type { HorarioBlock } from '../../modules/D_horarioParser';
import { ScreenHeader, sameName } from './M1_ui';
import type { ScreenProps } from './M1_ui';

const norm = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const color = (code: string) => (code === 'DD' || code === 'DN' ? C.primary : codeColor(code));

/** Mi Horario: the whole unit's month (1..31) as uploaded in the SOC, and a summary for the logged user only. */
export default function Horarios({ go }: ScreenProps) {
  const { boot, session } = useMobile();
  const user = session!.user;
  const blocks: HorarioBlock[] = boot?.horario?.blocks || [];
  const nominativo = norm(boot?.unidad?.nominativo || '');
  const block = blocks.find(b => nominativo && (norm(b.nominativo) === nominativo || norm(b.nominativo).includes(nominativo) || nominativo.includes(norm(b.nominativo))))
    || blocks.find(b => b.employees.some(e => sameName(e.nombre, user.nombres)))
    || blocks[0];
  const mine = block?.employees.find(e => sameName(e.nombre, user.nombres));
  const resumen = [
    { code: 'D', label: 'Días' }, { code: 'N', label: 'Noches' }, { code: 'F', label: 'Libres (F)' },
    { code: 'V', label: 'Vacaciones' }, { code: 'DD', label: 'Disp. Día' }, { code: 'DN', label: 'Disp. Noche' },
  ].map(d => ({ ...d, count: mine ? mine.codes.filter(c => c === d.code).length : 0 }));

  return (
    <div>
      <ScreenHeader title="Mi Horario" onBack={() => go('home')} />
      <div style={{ padding: 16 }}>
        {!block ? (
          <div style={{ textAlign: 'center', padding: '40px 10px', color: C.dim, fontSize: 12 }}>Aún no se ha cargado el horario de su zona en el SOC.</div>
        ) : (
          <>
            <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 14, marginBottom: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 14px', fontSize: 11 }}>
                <div><span style={{ color: C.soft }}>Cliente:</span> <strong>{block.cliente || boot?.cliente?.nombre || '—'}</strong></div>
                <div><span style={{ color: C.soft }}>Nominativo:</span> <strong>{block.nominativo || '—'}</strong></div>
                <div><span style={{ color: C.soft }}>Zona:</span> {block.zona || boot?.horario?.zona || '—'}</div>
                <div><span style={{ color: C.soft }}>Servicio:</span> {block.servicio || '—'}</div>
              </div>
            </div>
            <div style={{ fontSize: 10.5, color: C.soft, marginBottom: 8 }}>Solo se muestra el horario de tu unidad asignada.</div>
            <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 12, overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table style={{ borderCollapse: 'collapse', fontSize: 10.5, whiteSpace: 'nowrap' }}>
                <thead>
                  <tr>
                    <th style={{ position: 'sticky', left: 0, background: C.card, textAlign: 'left', padding: '4px 8px', color: C.soft, borderBottom: `1px solid ${C.border}`, zIndex: 1 }}>Colaborador</th>
                    {block.dayHeaders.map((d, i) => <th key={i} style={{ textAlign: 'center', padding: '4px 6px', color: C.soft, fontSize: 9, borderBottom: `1px solid ${C.border}` }}>{d.dayName}<br />{d.dayNum}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {block.employees.map((emp, i) => {
                    const isMe = emp === mine;
                    return (
                      <tr key={i} style={isMe ? { background: `${C.primary}1f` } : undefined}>
                        <td style={{ position: 'sticky', left: 0, background: isMe ? '#25255a' : C.card, padding: '4px 8px', fontWeight: 700, zIndex: 1 }}>{emp.nombre}{isMe && ' (yo)'}</td>
                        {emp.codes.map((code, j) => (
                          <td key={j} style={{ textAlign: 'center', padding: 4 }}>
                            {code && <span style={{ display: 'inline-block', minWidth: 16, padding: '1px 4px', borderRadius: 3, fontSize: 9.5, fontWeight: 700, background: `${color(code)}33`, color: code === 'N' ? C.soft : color(code) }}>{code}</span>}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ fontSize: 11, color: C.soft, margin: '16px 0 8px' }}>Mi resumen del mes</div>
            {mine ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
                {resumen.map(r => (
                  <div key={r.code} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: r.code === 'N' ? C.soft : color(r.code) }}>{r.count}</div>
                    <div style={{ fontSize: 9, color: C.soft, marginTop: 2 }}>{r.label}</div>
                  </div>
                ))}
              </div>
            ) : <div style={{ fontSize: 11, color: C.dim }}>Su nombre no figura en el horario cargado de esta unidad.</div>}
          </>
        )}
      </div>
    </div>
  );
}

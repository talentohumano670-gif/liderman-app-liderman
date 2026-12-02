import { useMemo, useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import type { Json } from '../store';
import { QrScanner, parseQr } from '../Camera';
import { useOnSite } from './M1_data';
import { Badge, ScreenHeader, empty, sameName } from './M1_ui';
import type { ScreenProps } from './M1_ui';

const ESTADO_COLOR: Record<string, string> = { Activo: '#16c98d', Pasivo: '#B9B0FF', 'De Vacaciones': '#f6b93b', Vacaciones: '#f6b93b', 'Con Permiso': '#f1556c', Permiso: '#f1556c' };

/** Empleados del cliente: tap once to register ingreso, again for salida; or mark by scanning the colaborador QR. */
export default function Empleados({ go }: ScreenProps) {
  const { boot, enqueue } = useMobile();
  const { empleados } = useOnSite();
  const [search, setSearch] = useState('');
  const [scan, setScan] = useState(false);
  const [msg, setMsg] = useState<{ text: string; color: string } | null>(null);

  const colaboradores: Json[] = useMemo(() => boot?.colaboradores || [], [boot]);
  const rows = useMemo(() => colaboradores.map(c => {
    const regs = empleados.filter(e => (c.cedula && e.cedula === c.cedula) || sameName(e.nombre, c.nombres));
    const open = regs.find(e => !e.horaSalida);
    const last = open || regs[0];
    return { c, open, last };
  }), [colaboradores, empleados]);

  const toggle = (c: Json, viaQr = false) => {
    if (c.estado && c.estado !== 'Activo') { setMsg({ text: `Acceso denegado: ${c.nombres} está ${String(c.estado).toLowerCase()}.`, color: C.danger }); return; }
    const row = rows.find(r => r.c === c);
    if (row?.open) {
      if (!row.open.uuid) { setMsg({ text: 'Este ingreso aún no tiene identificador del servidor.', color: C.warning }); return; }
      enqueue('empleado', 'salida', { viaQr }, row.open.uuid);
      setMsg({ text: `Salida registrada: ${c.nombres}`, color: C.soft });
    } else {
      enqueue('empleado', 'create', { nombre: c.nombres, cedula: c.cedula || '', area: c.area || '', cargo: c.cargo || '', viaQr });
      setMsg({ text: `Ingreso registrado: ${c.nombres}`, color: C.success });
    }
    navigator.vibrate?.(60);
  };

  const onScan = (text: string) => {
    setScan(false);
    const q = parseQr(text);
    const c = q.kind === 'colaborador' ? colaboradores.find(x => String(x.id) === q.parts[0] || sameName(x.nombres, q.parts[1])) : undefined;
    if (!c) { setMsg({ text: 'El código QR no corresponde a un empleado de esta unidad.', color: C.danger }); return; }
    toggle(c, true);
  };

  const q = search.trim().toLowerCase();
  const visible = rows.filter(r => !q || String(r.c.nombres).toLowerCase().includes(q) || String(r.c.cedula || '').includes(q));

  return (
    <div>
      <ScreenHeader title="Empleados del Cliente" onBack={() => go('home')} right={<i className="ri-qr-scan-2-line" role="button" aria-label="Escanear QR" onClick={() => setScan(true)} style={{ fontSize: 22, color: C.success, cursor: 'pointer', padding: 4 }} />} />
      <div style={{ padding: '12px 16px 0' }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nombre..." style={{ width: '100%', padding: '9px 12px', background: C.card, border: `1px solid ${C.border}`, borderRadius: 9, color: C.text, fontSize: 16, boxSizing: 'border-box' }} />
        {msg && <div onClick={() => setMsg(null)} style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, border: `1px solid ${msg.color}`, color: msg.color, fontSize: 11.5 }}>{msg.text}</div>}
      </div>
      <div style={{ padding: '12px 16px' }}>
        {visible.map(({ c, open, last }) => {
          const permitido = !c.estado || c.estado === 'Activo';
          const color = ESTADO_COLOR[c.estado] || C.success;
          const accion = !open ? 'Toque para registrar ingreso' : 'Toque para registrar salida';
          return (
            <div key={c.id} role="button" onClick={() => toggle(c)} style={{ background: C.card, border: `1px solid ${permitido ? C.border : C.danger}`, borderRadius: 12, padding: 12, marginBottom: 10, cursor: 'pointer' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{c.nombres}</div>
                  <div style={{ fontSize: 10.5, color: C.soft }}>{c.cargo || '—'} · {c.area || '—'}</div>
                  <div style={{ fontSize: 10, color: C.dim, marginTop: 2 }}>Depto: {c.departamento || c.area || '—'} · Jefe inmediato: {c.jefeInmediato || c.jefe || '—'}</div>
                  {last && <div style={{ fontSize: 10, color: C.dim, marginTop: 3 }}>Ingresó {last.horaIngreso}{last.horaSalida && ` · Salió ${last.horaSalida}`}</div>}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}>
                  <Badge color={color} size={9.5}>{c.estado || 'Activo'}</Badge>
                  <Badge color={permitido ? C.success : C.danger} size={9}><i className={permitido ? 'ri-checkbox-circle-fill' : 'ri-close-circle-fill'} style={{ marginRight: 3 }} />{permitido ? 'Acceso permitido' : 'Acceso denegado'}</Badge>
                  {open && <Badge color={C.primary} size={9}>Dentro</Badge>}
                </div>
              </div>
              {permitido && <div style={{ marginTop: 8, fontSize: 10, color: C.primary, fontWeight: 600 }}>{accion}</div>}
            </div>
          );
        })}
        {!visible.length && <div style={empty}>{colaboradores.length ? 'Nadie coincide con la búsqueda.' : 'Sin empleados registrados para esta unidad (se cargan desde Estructura Central en el SOC).'}</div>}
      </div>
      {scan && <QrScanner title="Escanear QR de Empleado" onResult={onScan} onClose={() => setScan(false)} />}
    </div>
  );
}

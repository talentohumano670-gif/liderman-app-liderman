import { useEffect, useMemo, useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import type { Json } from '../store';
import { QrScanner, parseQr } from '../Camera';
import { currentPosition, lastPosition } from '../gps';
import { Badge, ScreenHeader, horaLocal } from './M1_ui';
import type { ScreenProps } from './M1_ui';

const toMin = (h: string) => { const [a, b] = String(h || '').split(':').map(Number); return Number.isFinite(a) ? a * 60 + (b || 0) : NaN; };
const todayDM = () => new Date().toLocaleDateString('es-EC', { day: '2-digit', month: '2-digit', timeZone: 'America/Guayaquil' });

/** Local "Google-Maps-like" backgrounds (no map API, no tiles). */
const MAP_BG = {
  mapa: `radial-gradient(ellipse 220px 150px at 82% 15%,#a7ddf7 0%,#a7ddf7 58%,transparent 62%),
    radial-gradient(ellipse 170px 120px at 15% 82%,#c8e7bd 0%,#c8e7bd 55%,transparent 60%),
    linear-gradient(115deg,transparent 42%,#fbdf90 43%,#fbdf90 46%,transparent 47%),
    repeating-linear-gradient(0deg,transparent,transparent 30px,#dcdfd6 31px,#dcdfd6 32px),
    repeating-linear-gradient(90deg,transparent,transparent 30px,#dcdfd6 31px,#dcdfd6 32px),#f2f0eb`,
  satelital: `radial-gradient(ellipse 200px 140px at 80% 18%,#1f4e6b 0%,#1f4e6b 55%,transparent 62%),
    radial-gradient(ellipse 180px 120px at 18% 80%,#2f5a2a 0%,#2f5a2a 55%,transparent 62%),
    radial-gradient(circle 60px at 55% 50%,#4a4d3e 0%,transparent 70%),
    linear-gradient(115deg,transparent 42%,#8a8270 43%,#8a8270 46%,transparent 47%),
    repeating-linear-gradient(35deg,#3d4a33 0 14px,#46523a 14px 28px)`,
};

/** Rondas: map of marking points on top, today's points below. Points are marked only by scanning their QR. */
export default function Rondas({ go }: ScreenProps) {
  const { boot, session, queue, enqueue } = useMobile();
  const [mode, setMode] = useState<'mapa' | 'satelital'>('mapa');
  const [scan, setScan] = useState(false);
  const [msg, setMsg] = useState<{ text: string; color: string } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [me, setMe] = useState(lastPosition);
  useEffect(() => { const t = setInterval(() => { setNow(new Date()); setMe(lastPosition); }, 30000); return () => clearInterval(t); }, []);

  const unidad: Json = boot?.unidad;
  const puntos: Json[] = unidad?.puntosRonda || [];

  // Marks of today: queued locally + synced (boot.rondas for this user).
  const marks = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of (boot?.rondas || []) as Json[]) if (r.fecha === todayDM()) m.set(String(r.punto), String(r.horario || ''));
    for (const o of queue) if (o.tipo === 'ronda' && o.action === 'create' && new Date(o.at).toDateString() === new Date().toDateString()) m.set(String(o.data.puntoNombre), horaLocal(o.at));
    return m;
  }, [boot, queue]);

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const rows = puntos.map(p => {
    const hora = p.horario || p.hora || '';
    const sched = toMin(hora);
    const marcado = marks.get(String(p.nombre)) || '';
    const overdue = !marcado && Number.isFinite(sched) && nowMin > sched + 15;
    const color = marcado ? C.success : overdue ? C.danger : C.warning;
    return { p, hora, marcado, overdue, color, label: marcado ? 'Marcado' : overdue ? 'No marcado' : 'Pendiente' };
  }).sort((a, b) => toMin(a.hora) - toMin(b.hora));

  // Project coordinates into the map box (bounding box of points + me, with padding).
  const coords = [...puntos.map(p => ({ lat: +p.lat, lng: +p.lng })), ...(me ? [me] : [])].filter(c => Number.isFinite(c.lat) && Number.isFinite(c.lng));
  const lats = coords.map(c => c.lat), lngs = coords.map(c => c.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const pos = (lat: number, lng: number) => ({
    left: `${12 + (maxLng - minLng > 1e-9 ? (lng - minLng) / (maxLng - minLng) : 0.5) * 76}%`,
    top: `${14 + (maxLat - minLat > 1e-9 ? (maxLat - lat) / (maxLat - minLat) : 0.5) * 70}%`,
  });

  const onScan = async (text: string) => {
    setScan(false);
    const q = parseQr(text);
    if (q.kind !== 'punto') { setMsg({ text: 'El código escaneado no es un punto de ronda.', color: C.danger }); return; }
    const [id, nombre, , , hora, un] = q.parts;
    if (unidad && un && un !== `UN-${unidad.id}`) { setMsg({ text: 'Este punto pertenece a otra unidad. Verifique su asignación.', color: C.danger }); return; }
    const punto = puntos.find(p => String(p.id) === id) || { id, nombre, horario: hora };
    const sched = toMin(punto.horario || punto.hora || hora);
    const fuera = String(punto.tipo || 'Obligatorio') !== 'Aleatorio' && Number.isFinite(sched) && Math.abs(nowMin - sched) > 30;
    const gps = await currentPosition();
    enqueue('ronda', 'create', { puntoId: punto.id, puntoNombre: punto.nombre || nombre, lat: gps?.lat ?? null, lng: gps?.lng ?? null, horario: punto.horario || punto.hora || hora || '', fueraDeHorario: fuera });
    navigator.vibrate?.(80);
    setMsg({ text: `Punto "${punto.nombre || nombre}" marcado ${fuera ? 'fuera de horario' : 'correctamente'}${gps ? '' : ' (sin GPS)'}.`, color: fuera ? C.warning : C.success });
  };

  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader title="Rondas" onBack={() => go('home')} right={<i className="ri-qr-scan-2-line" role="button" aria-label="Escanear punto" onClick={() => setScan(true)} style={{ fontSize: 22, color: C.success, cursor: 'pointer', padding: 4 }} />} />
      <div style={{ height: '38vh', minHeight: 220, position: 'relative', flexShrink: 0, overflow: 'hidden', background: MAP_BG[mode] }}>
        {rows.map(r => Number.isFinite(+r.p.lat) && (
          <div key={r.p.id} style={{ position: 'absolute', ...pos(+r.p.lat, +r.p.lng), transform: 'translate(-50%,-100%)', textAlign: 'center' }}>
            <i className="ri-map-pin-fill" style={{ fontSize: 26, color: r.color, filter: 'drop-shadow(0 2px 2px rgba(0,0,0,.35))' }} />
            <div style={{ fontSize: 9, fontWeight: 700, color: mode === 'mapa' ? '#1b1b1b' : '#fff', background: mode === 'mapa' ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.5)', padding: '1px 4px', borderRadius: 4, whiteSpace: 'nowrap' }}>{r.p.nombre}</div>
          </div>
        ))}
        {me && <div title="Mi ubicación" style={{ position: 'absolute', ...pos(me.lat, me.lng), width: 14, height: 14, borderRadius: '50%', background: '#4285F4', border: '3px solid #fff', transform: 'translate(-50%,-50%)', boxShadow: '0 0 0 6px rgba(66,133,244,.25)' }} />}
        <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 6 }}>
          {(['mapa', 'satelital'] as const).map(m => (
            <span key={m} role="button" onClick={() => setMode(m)} style={{ padding: '4px 10px', borderRadius: 6, fontSize: 10, fontWeight: 700, cursor: 'pointer', background: mode === m ? C.primary : C.card, color: mode === m ? '#fff' : C.soft, border: mode === m ? 'none' : `1px solid ${C.border}` }}>{m === 'mapa' ? 'Mapa' : 'Satelital'}</span>
          ))}
        </div>
        {!puntos.length && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#333', fontSize: 12, fontWeight: 600 }}>Sin puntos configurados</div>}
      </div>
      <div style={{ flex: 1, padding: '14px 16px' }}>
        <button onClick={() => setScan(true)} style={{ width: '100%', padding: 11, border: 'none', borderRadius: 10, background: C.success, color: '#04231a', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', marginBottom: 12 }}><i className="ri-qr-scan-2-line" style={{ marginRight: 6 }} />Escanear QR del punto</button>
        {msg && <div onClick={() => setMsg(null)} style={{ marginBottom: 12, padding: '8px 10px', borderRadius: 8, border: `1px solid ${msg.color}`, color: msg.color, fontSize: 11.5 }}>{msg.text}</div>}
        <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}>Puntos de marcación — turno actual</div>
        {rows.map(r => (
          <div key={r.p.id} style={{ background: C.card, border: `1px solid ${r.overdue ? C.danger : C.border}`, borderRadius: 12, padding: 12, marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: `${r.color}26`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><i className="ri-qr-scan-2-line" style={{ fontSize: 18, color: r.color }} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{r.p.nombre}</div>
                <div style={{ fontSize: 10.5, color: C.soft }}>Horario: {r.hora || '—'}{r.p.tipo ? ` · ${r.p.tipo}` : ''}{r.marcado && ` · Marcado ${r.marcado}`}</div>
              </div>
              <Badge color={r.color}>{r.label}</Badge>
            </div>
            {r.overdue && <div style={{ marginTop: 8, padding: '8px 10px', background: `${C.danger}1a`, border: `1px solid ${C.danger}`, borderRadius: 8, fontSize: 10.5, color: C.danger, display: 'flex', alignItems: 'center', gap: 6 }}><i className="ri-alarm-warning-line" />Punto sin marcar — realice la ronda ahora</div>}
          </div>
        ))}
        {!rows.length && <div style={{ textAlign: 'center', padding: 24, color: C.dim, fontSize: 12 }}>Su unidad no tiene puntos de marcación. El SOC los crea en "Marcaciones de Rondas".</div>}
        <div style={{ fontSize: 10, color: C.dim, textAlign: 'center', marginTop: 6 }}>Usuario: {session?.user.nombres}</div>
      </div>
      {scan && <QrScanner title="Escanear punto de ronda" onResult={onScan} onClose={() => setScan(false)} />}
    </div>
  );
}

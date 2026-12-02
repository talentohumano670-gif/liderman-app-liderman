/**
 * Líder Zonal — QR visit to a unit. First scan records the entry (`visita_zonal:create` with GPS),
 * the next scan records the exit. Leaving before 15 minutes asks for confirmation.
 * The open visit is kept in localStorage so it survives closing the app or losing coverage.
 */
import { useCallback, useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import type { Json } from '../store';
import { QrScanner, parseQr } from '../Camera';
import { currentPosition } from '../gps';

const KEY = 'm:visitaZonal';
interface OpenVisit { uuid: string; start: number; lugar: string }
const readOpen = (): OpenVisit | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const writeOpen = (v: OpenVisit | null) => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* ignore */ } };

type Step = { kind: 'scan' } | { kind: 'invalid'; text: string } | { kind: 'warning'; minutos: number } | { kind: 'done'; text: string };

export default function QrVisita({ onClose }: { onClose: () => void }) {
  const { enqueue, boot } = useMobile();
  const [open, setOpen] = useState<OpenVisit | null>(readOpen);
  const [step, setStep] = useState<Step>({ kind: 'scan' });
  const [busy, setBusy] = useState(false);

  const registrarSalida = useCallback((visit: OpenVisit) => {
    const minutos = Math.floor((Date.now() - visit.start) / 60000);
    enqueue('visita_zonal', 'salida', { observacion: minutos < 15 ? `Salida anticipada (${minutos} min)` : '' }, visit.uuid);
    writeOpen(null); setOpen(null);
    setStep({ kind: 'done', text: `Salida registrada de ${visit.lugar} (${minutos} min de visita).` });
  }, [enqueue]);

  const onResult = useCallback(async (text: string) => {
    const qr = parseQr(text);
    if (qr.kind !== 'unidad' && qr.kind !== 'zonal') {
      setStep({ kind: 'invalid', text: 'El código escaneado no corresponde a una unidad o cliente de App Liderman.' });
      return;
    }
    if (open) {
      const minutos = Math.floor((Date.now() - open.start) / 60000);
      if (minutos < 15) setStep({ kind: 'warning', minutos });
      else registrarSalida(open);
      return;
    }
    setBusy(true);
    const zonal: Json[] = boot?.zonal || [];
    let unidadId: number | undefined, clienteId: number | undefined, lugar = qr.parts[1] || 'Unidad';
    if (qr.kind === 'unidad') {
      unidadId = Number(qr.parts[0]);
      const cli = zonal.find(c => c.unidades.some((u: Json) => u.id === unidadId));
      clienteId = cli?.id;
    } else {
      clienteId = Number(qr.parts[0]);
      const cli = zonal.find(c => c.id === clienteId);
      unidadId = cli?.unidades?.[0]?.id;
      lugar = cli?.nombre || lugar;
    }
    const pos = await currentPosition();
    const uuid = enqueue('visita_zonal', 'create', { unidadId, clienteId, lat: pos?.lat, lng: pos?.lng, qr: text.slice(0, 200) });
    const visit = { uuid, start: Date.now(), lugar };
    writeOpen(visit); setOpen(visit); setBusy(false);
    setStep({ kind: 'done', text: `Ingreso registrado en ${lugar}. Escanee nuevamente el QR al salir de la unidad.` });
  }, [open, boot, enqueue, registrarSalida]);

  const title = open ? 'Registrar Salida de Unidad' : 'Registrar Ingreso a Unidad';

  if (step.kind === 'scan' && !busy) return <QrScanner title={title} onResult={onResult} onClose={onClose} />;

  const btn = (label: string, onClick: () => void, primary = true, color: string = C.primary): React.ReactNode => (
    <button onClick={onClick} style={{ flex: 1, padding: 12, border: primary ? 'none' : `1px solid ${C.border}`, borderRadius: 9, background: primary ? color : 'transparent', color: primary ? (color === C.warning ? '#241a04' : '#fff') : C.soft, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{label}</button>
  );

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000', zIndex: 300, display: 'flex', flexDirection: 'column', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
        <i className="ri-close-line" onClick={onClose} role="button" aria-label="Cerrar" style={{ fontSize: 22, color: '#fff', cursor: 'pointer' }} />
        <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{title}</div>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, color: '#fff', textAlign: 'center' }}>
        {busy && <><i className="ri-map-pin-time-line" style={{ fontSize: 44, color: C.primary }} /><div style={{ fontSize: 13 }}>Registrando ingreso y ubicación GPS…</div></>}
        {!busy && step.kind === 'warning' && open && (
          <>
            <i className="ri-time-line" style={{ fontSize: 44, color: C.warning }} />
            <div style={{ fontSize: 14, fontWeight: 700 }}>Su visita a la unidad tiene menos de 15 minutos</div>
            <div style={{ fontSize: 13 }}>Ingresó a {open.lugar} hace {step.minutos} min. ¿Desea continuar con el registro de salida de todas formas?</div>
            <div style={{ display: 'flex', gap: 10, width: '100%' }}>
              {btn('Cancelar', onClose, false)}
              {btn('Sí, continuar', () => registrarSalida(open), true, C.warning)}
            </div>
          </>
        )}
        {!busy && step.kind === 'invalid' && (
          <>
            <i className="ri-error-warning-line" style={{ fontSize: 44, color: C.danger }} />
            <div style={{ fontSize: 13 }}>{step.text}</div>
            <div style={{ display: 'flex', gap: 10, width: '100%' }}>{btn('Cerrar', onClose, false)}{btn('Volver a escanear', () => setStep({ kind: 'scan' }))}</div>
          </>
        )}
        {!busy && step.kind === 'done' && (
          <>
            <i className="ri-checkbox-circle-line" style={{ fontSize: 44, color: C.success }} />
            <div style={{ fontSize: 13 }}>{step.text}</div>
            <div style={{ fontSize: 11, color: C.soft }}>Se sincroniza con el SOC automáticamente, incluso si ahora no hay cobertura.</div>
            <div style={{ display: 'flex', width: '100%' }}>{btn('Listo', onClose)}</div>
          </>
        )}
      </div>
    </div>
  );
}

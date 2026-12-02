import { useEffect, useRef, useState } from 'react';
import { api } from '../../shared/api';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import { ScreenHeader } from './M1_ui';
import type { ScreenProps } from './M1_ui';

interface Msg { from: 'bot' | 'user'; text: string; local?: boolean }

/**
 * Liderbot chat. Connected to the server, messages go to Liderbot (AI when configured) through
 * POST /api/liderbot/chat, acting only on the logged-in user. Without coverage it says so and offers WhatsApp.
 * In demo mode it answers locally.
 */
export default function Liderbot({ go }: ScreenProps) {
  const { session, boot, online, demo } = useMobile();
  const nombre = session!.user.nombres.split(/\s+/).slice(-2, -1)[0] || session!.user.nombres.split(/\s+/)[0];
  const numero = String(boot?.liderbotNumero || '').replace(/\D/g, '');
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([{ from: 'bot', text: `Hola ${nombre} 👋 Soy Liderbot, tu asistente virtual. ¿En qué puedo ayudarte?`, local: true }]);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy]);

  const localReply = (t: string) => {
    const q = t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (/codigo|traslado/.test(q)) return 'Para generar un código de traslado (válido 20 minutos) escríbeme por WhatsApp indicando la unidad de destino.';
    if (/cerrar|turno/.test(q)) return 'Para cerrar tu turno registra la salida en Asistencia con tu selfie, o escríbeme por WhatsApp "cerrar sesión".';
    return 'No puedo resolver esta consulta desde aquí. Te comunico con el administrador: usa el botón Llamada en Inicio.';
  };

  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setText('');
    // Conversation so far (server answers only), sent as context for the AI.
    const history = msgs.filter(m => !m.local).map(m => ({ role: m.from === 'user' ? 'user' : 'assistant', text: m.text }));
    setMsgs(m => [...m, { from: 'user', text: t }]);
    if (demo) { setTimeout(() => setMsgs(m => [...m, { from: 'bot', text: localReply(t), local: true }]), 400); return; }
    if (!online) {
      setMsgs(m => [...m, { from: 'bot', local: true, text: numero
        ? 'Sin conexión: no puedo responder ahora. Toca el ícono de WhatsApp arriba para escribirme por ese canal cuando tengas señal.'
        : 'Sin conexión: no puedo responder ahora. Intenta de nuevo cuando tengas señal o usa el botón Llamada en Inicio.' }]);
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ reply: string | null }>('/liderbot/chat', { body: { message: t, history } });
      setMsgs(m => [...m, { from: 'bot', text: r.reply || 'Mensaje recibido. El administrador te contactará.' }]);
    } catch (e) {
      setMsgs(m => [...m, { from: 'bot', local: true, text: `No pude responder ahora (${(e as Error).message}). Intenta nuevamente o usa el botón Llamada en Inicio.` }]);
    } finally { setBusy(false); }
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader title={<div><div>Liderbot</div><div style={{ fontSize: 9.5, color: online || demo ? C.success : C.warning, fontWeight: 400 }}>{online || demo ? 'En línea' : 'Sin conexión'}</div></div>} onBack={() => go('home')}
        right={numero ? <a href={`https://wa.me/${numero}`} target="_blank" rel="noreferrer" aria-label="Abrir WhatsApp" style={{ color: C.success, fontSize: 22 }}><i className="ri-whatsapp-line" /></a> : undefined}>
        <div style={{ width: 30, height: 30, borderRadius: '50%', background: `${C.success}26`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><i className="ri-robot-2-line" style={{ fontSize: 16, color: C.success }} /></div>
      </ScreenHeader>
      <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {msgs.map((m, i) => (
          <div key={i} style={{ maxWidth: '80%', padding: '9px 12px', borderRadius: 10, fontSize: 12.5, lineHeight: 1.4, whiteSpace: 'pre-wrap', alignSelf: m.from === 'bot' ? 'flex-start' : 'flex-end', background: m.from === 'bot' ? `${C.success}1f` : C.primary, color: m.from === 'bot' ? C.text : '#fff' }}>{m.text}</div>
        ))}
        {busy && <div style={{ alignSelf: 'flex-start', fontSize: 11.5, color: C.soft }}>Liderbot está escribiendo…</div>}
        <div ref={end} />
      </div>
      <form onSubmit={e => { e.preventDefault(); send(); }} style={{ padding: '12px 16px', borderTop: `1px solid ${C.border}`, display: 'flex', gap: 8 }}>
        <input value={text} onChange={e => setText(e.target.value)} maxLength={1000} placeholder="Escribe tu mensaje..." style={{ flex: 1, minWidth: 0, padding: '10px 12px', background: C.card, border: `1px solid ${C.border}`, borderRadius: 20, color: C.text, fontSize: 16 }} />
        <button type="submit" disabled={busy} aria-label="Enviar" style={{ opacity: busy ? 0.6 : 1,  width: 40, height: 40, borderRadius: '50%', background: C.success, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}><i className="ri-send-plane-fill" style={{ color: '#04231a', fontSize: 16 }} /></button>
      </form>
    </div>
  );
}

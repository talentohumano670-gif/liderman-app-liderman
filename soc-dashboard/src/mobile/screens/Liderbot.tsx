import { useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import { ScreenHeader } from './M1_ui';
import type { ScreenProps } from './M1_ui';

interface Msg { from: 'bot' | 'user'; text: string }

/**
 * Liderbot: the virtual agent runs on the WhatsApp Business number configured in the SOC.
 * Messages typed here are sent through WhatsApp (deep link); without a configured number the bot answers locally with guidance.
 */
export default function Liderbot({ go }: ScreenProps) {
  const { session, boot } = useMobile();
  const nombre = session!.user.nombres.split(/\s+/).slice(-2, -1)[0] || session!.user.nombres.split(/\s+/)[0];
  const numero = String(boot?.liderbotNumero || '').replace(/\D/g, '');
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([{ from: 'bot', text: `Hola ${nombre} 👋 Soy Liderbot, tu asistente virtual. ¿En qué puedo ayudarte fuera de horario de administración?` }]);

  const localReply = (t: string) => {
    const q = t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (/codigo|traslado/.test(q)) return 'Para generar un código de traslado (válido 20 minutos) escríbeme por WhatsApp indicando la unidad de destino.';
    if (/cerrar|turno/.test(q)) return 'Para cerrar tu turno registra la salida en Asistencia con tu selfie, o escríbeme por WhatsApp "cerrar sesión".';
    return 'No puedo resolver esta consulta desde aquí. Te comunico con el administrador: usa el botón Llamada en Inicio.';
  };

  const send = () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    setMsgs(m => [...m, { from: 'user', text: t }]);
    if (numero) {
      window.open(`https://wa.me/${numero}?text=${encodeURIComponent(t)}`, '_blank');
      setMsgs(m => [...m, { from: 'bot', text: 'Abrí WhatsApp con tu mensaje. Te responderé por ese canal.' }]);
    } else {
      setTimeout(() => setMsgs(m => [...m, { from: 'bot', text: localReply(t) }]), 400);
    }
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader title={<div><div>Liderbot</div><div style={{ fontSize: 9.5, color: C.success, fontWeight: 400 }}>En línea</div></div>} onBack={() => go('home')}
        right={numero ? <a href={`https://wa.me/${numero}`} target="_blank" rel="noreferrer" aria-label="Abrir WhatsApp" style={{ color: C.success, fontSize: 22 }}><i className="ri-whatsapp-line" /></a> : undefined}>
        <div style={{ width: 30, height: 30, borderRadius: '50%', background: `${C.success}26`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><i className="ri-robot-2-line" style={{ fontSize: 16, color: C.success }} /></div>
      </ScreenHeader>
      <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {msgs.map((m, i) => (
          <div key={i} style={{ maxWidth: '80%', padding: '9px 12px', borderRadius: 10, fontSize: 12.5, lineHeight: 1.4, alignSelf: m.from === 'bot' ? 'flex-start' : 'flex-end', background: m.from === 'bot' ? `${C.success}1f` : C.primary, color: m.from === 'bot' ? C.text : '#fff' }}>{m.text}</div>
        ))}
      </div>
      <form onSubmit={e => { e.preventDefault(); send(); }} style={{ padding: '12px 16px', borderTop: `1px solid ${C.border}`, display: 'flex', gap: 8 }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Escribe tu mensaje..." style={{ flex: 1, minWidth: 0, padding: '10px 12px', background: C.card, border: `1px solid ${C.border}`, borderRadius: 20, color: C.text, fontSize: 16 }} />
        <button type="submit" aria-label="Enviar" style={{ width: 40, height: 40, borderRadius: '50%', background: C.success, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}><i className="ri-send-plane-fill" style={{ color: '#04231a', fontSize: 16 }} /></button>
      </form>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { api } from '../shared/api';
import { useApp, nextId } from '../store/AppStore';
import { C, tint } from '../lib/theme';
import { card } from '../components/ui';
import { Toggle } from './C_Toggle';

interface Schedule { id: number; dias: string; inicio: string; fin: string; activo: boolean }
interface ChatMsg { from: 'user' | 'bot'; text: string; time: string; usuario?: string; canal?: string }
interface Attention { id: number; fecha: string; hora: string; usuario: string; motivo: string; estado: string; escalado: boolean; canal?: string; ia?: boolean }
interface TestMsg { from: 'user' | 'bot'; text: string; estado?: string; ia?: boolean }

const canalLabel: Record<string, string> = { whatsapp: 'WhatsApp', app: 'App', panel: 'Panel' };
const estadoColor = (e: string) => (e === 'Cerrado' ? C.success : e === 'Derivado' ? C.warning : C.danger);

/** Demo mode (no server): fixed answers so the panel can be explored. */
function demoReply(text: string): TestMsg {
  const t = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/codigo|traslado/.test(t)) return { from: 'bot', text: 'Código de traslado a Azotea / Chiller: TR-482913. Válido por 20 minutos. (demostración)', estado: 'Cerrado' };
  if (/cerrar|termine|turno/.test(t)) return { from: 'bot', text: 'Turno cerrado correctamente. Buen descanso. (demostración)', estado: 'Cerrado' };
  if (/hola|buenas|ayuda/.test(t)) return { from: 'bot', text: 'Hola, soy Liderbot. Puedo generar códigos de traslado, cerrar tu turno o consultar tu horario. ¿Qué necesitas?', estado: 'Cerrado' };
  return { from: 'bot', text: 'No puedo resolver esta consulta. Ya notifiqué al administrador. (demostración)', estado: 'No Atendido' };
}

/** "Probar Liderbot": the administrator chats with the bot from the panel (server mode uses the real AI). */
function ProbarLiderbot({ serverMode }: { serverMode: boolean }) {
  const [msgs, setMsgs] = useState<TestMsg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [msgs, busy]);
  const send = async () => {
    const message = text.trim();
    if (!message || busy) return;
    setText('');
    const history = msgs.filter(m => !m.estado || m.from === 'bot').map(m => ({ role: m.from === 'user' ? 'user' : 'assistant', text: m.text }));
    setMsgs(m => [...m, { from: 'user', text: message }]);
    if (!serverMode) { setMsgs(m => [...m, demoReply(message)]); return; }
    setBusy(true);
    try {
      const r = await api<{ reply: string | null; estado: string; ia: boolean }>('/liderbot/probar', { body: { message, history } });
      setMsgs(m => [...m, { from: 'bot', text: r.reply || '(sin respuesta)', estado: r.estado, ia: r.ia }]);
    } catch (e) {
      setMsgs(m => [...m, { from: 'bot', text: `No se pudo contactar a Liderbot: ${(e as Error).message}`, estado: 'Error' }]);
    } finally { setBusy(false); }
  };
  return (
    <div style={{ ...card, marginTop: 16 }}>
      <div style={{ fontSize: 11, color: C.soft, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}><i className="ri-chat-smile-3-line" />Probar Liderbot</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto', marginBottom: 10 }}>
        {!msgs.length && <div style={{ fontSize: 11.5, color: C.soft }}>Escriba como lo haría un agente: "Necesito un código de traslado a Azotea", "¿Cuál es mi horario?", "Terminé mi turno".</div>}
        {msgs.map((m, i) => (
          <div key={i} style={{ maxWidth: '80%', padding: '9px 12px', borderRadius: 10, fontSize: 12.5, lineHeight: 1.4, background: m.from === 'bot' ? '#16c98d1f' : '#6A5AE01f', alignSelf: m.from === 'bot' ? 'flex-start' : 'flex-end', whiteSpace: 'pre-wrap' }}>
            {m.text}
            {m.estado && <div style={{ fontSize: 9.5, color: estadoColor(m.estado), marginTop: 4 }}>{m.estado}{m.ia ? ' · IA' : ''}</div>}
          </div>
        ))}
        {busy && <div style={{ fontSize: 11.5, color: C.soft }}><i className="ri-loader-4-line" style={{ marginRight: 4 }} />Liderbot está escribiendo…</div>}
        <div ref={end} />
      </div>
      <form onSubmit={e => { e.preventDefault(); send(); }} style={{ display: 'flex', gap: 8 }}>
        <input value={text} onChange={e => setText(e.target.value)} maxLength={1000} placeholder="Escriba un mensaje para Liderbot…" style={{ ...fieldInput, marginTop: 0, flex: 1, padding: '8px 10px' }} />
        <button type="submit" disabled={busy || !text.trim()} style={{ padding: '8px 14px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', opacity: busy || !text.trim() ? 0.6 : 1 }}><i className="ri-send-plane-2-fill" /></button>
      </form>
    </div>
  );
}

const capabilityDefs = [
  { key: 'generarCodigos', label: 'Generar códigos de ronda/zonales', icon: 'ri-qr-code-line' },
  { key: 'cerrarSesiones', label: 'Cerrar sesiones de agentes', icon: 'ri-logout-box-line' },
  { key: 'dialogo', label: 'Diálogo con usuarios (consultas)', icon: 'ri-chat-3-line' },
];

const fieldInput: CSSProperties = { width: '100%', marginTop: 3, padding: '6px 8px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, color: C.text, fontSize: 12.5, boxSizing: 'border-box' };
const smallInput: CSSProperties = { padding: '7px 8px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, color: C.text, fontSize: 11, boxSizing: 'border-box', minWidth: 0 };
const thS: CSSProperties = { textAlign: 'left', padding: '6px 8px', color: C.soft, fontSize: 10, textTransform: 'uppercase', borderBottom: `1px solid ${C.border}` };

/** Liderbot — AI virtual agent (WhatsApp, app, panel): configuration, test chat, conversation preview and attention summary. */
export default function Liderbot() {
  const { state, setState } = useApp();
  const lb = state.liderbot;
  const schedules: Schedule[] = lb.schedules || [];
  const setLb = (patch: Record<string, unknown>) => setState(s => ({ liderbot: { ...s.liderbot, ...patch } }));
  const toggleCap = (key: string) => setState(s => ({ liderbot: { ...s.liderbot, capabilities: { ...s.liderbot.capabilities, [key]: !s.liderbot.capabilities[key] } } }));
  const setSchedules = (fn: (l: Schedule[]) => Schedule[]) => setState(s => ({ liderbot: { ...s.liderbot, schedules: fn(s.liderbot.schedules) } }));
  const newDia: string = state.newScheduleDia || '', newIni: string = state.newScheduleInicio || '', newFin: string = state.newScheduleFin || '';
  const addSchedule = () => {
    if (!newDia.trim() || !newIni || !newFin) return;
    setState(s => ({
      liderbot: { ...s.liderbot, schedules: [...s.liderbot.schedules, { id: nextId(s.liderbot.schedules), dias: newDia, inicio: newIni, fin: newFin, activo: true }] },
      newScheduleDia: '', newScheduleInicio: '', newScheduleFin: '',
    }));
  };
  const telHref = `tel:${String(lb.numeroAdmin || '').replace(/\s/g, '')}`;
  const [ia, setIa] = useState<{ ia: boolean; modelo: string | null } | null>(null);
  useEffect(() => {
    if (!state.serverMode) return;
    api<{ ia: boolean; modelo: string | null }>('/liderbot/status').then(setIa).catch(() => setIa(null));
  }, [state.serverMode]);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-robot-2-fill" style={{ color: C.success }} />Liderbot — Agente Virtual WhatsApp</h4>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, color: C.soft }}>{lb.enabled ? 'Activado' : 'Desactivado'}</span>
          <Toggle on={!!lb.enabled} onClick={() => setLb({ enabled: !lb.enabled })} label="Activar Liderbot" />
        </div>
      </div>

      <div style={{ ...card, padding: '10px 14px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
        <i className="ri-brain-line" style={{ fontSize: 18, color: ia?.ia ? C.success : C.warning }} />
        {!state.serverMode
          ? <span style={{ color: C.soft }}>Modo demostración: Liderbot responde con ejemplos. Con el servidor conectado usa inteligencia artificial (Claude).</span>
          : ia?.ia
            ? <span>Inteligencia artificial <strong style={{ color: C.success }}>activa</strong> <span style={{ color: C.soft }}>· Claude ({ia.modelo}) · atiende en WhatsApp (en horario), app celular y panel</span></span>
            : <span><strong style={{ color: C.warning }}>IA no configurada</strong> <span style={{ color: C.soft }}>· Liderbot responde con reglas automáticas. Configure ANTHROPIC_API_KEY en el servidor para activar Claude.</span></span>}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16, marginBottom: 16 }}>
        <div style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: tint(C.success), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><i className="ri-whatsapp-fill" style={{ fontSize: 20, color: C.success }} /></div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 10, color: C.soft }}>Número WhatsApp Business</label>
              <input value={lb.numero} onChange={e => setLb({ numero: e.target.value })} style={{ ...fieldInput, fontWeight: 600 }} />
              <div style={{ fontSize: 11, color: C.success, marginTop: 4 }}><i className="ri-checkbox-circle-fill" style={{ marginRight: 3 }} />Conectado</div>
            </div>
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 10, color: C.soft }}>Número del Administrador (escalamiento)</label>
            <input value={lb.numeroAdmin} onChange={e => setLb({ numeroAdmin: e.target.value })} style={fieldInput} />
            <div style={{ fontSize: 10.5, color: C.soft, marginTop: 4 }}>Se llamará a este número si Liderbot no puede resolver la consulta.</div>
          </div>
          <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}>Opciones que puede resolver</div>
          {capabilityDefs.map(cap => (
            <div key={cap.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid ${C.border}` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><i className={cap.icon} style={{ color: C.soft, fontSize: 15 }} /><span style={{ fontSize: 12.5 }}>{cap.label}</span></div>
              <Toggle small on={!!lb.capabilities?.[cap.key]} onClick={() => toggleCap(cap.key)} label={cap.label} />
            </div>
          ))}
        </div>

        <div style={card}>
          <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}>Horarios de activación (sin cobertura humana)</div>
          {schedules.map(sc => (
            <div key={sc.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', background: C.bg, borderRadius: 8, marginBottom: 8 }}>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{sc.dias}</div>
                <div style={{ fontSize: 11, color: C.soft }}>{sc.inicio} — {sc.fin}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span onClick={() => setSchedules(l => l.map(x => x.id === sc.id ? { ...x, activo: !x.activo } : x))}
                  style={{ padding: '3px 10px', borderRadius: 6, fontSize: 11, fontWeight: 600, background: tint(sc.activo ? C.success : C.soft), color: sc.activo ? C.success : C.soft, cursor: 'pointer' }}>{sc.activo ? 'Activo' : 'Inactivo'}</span>
                <i className="ri-delete-bin-line" onClick={() => setSchedules(l => l.filter(x => x.id !== sc.id))} style={{ color: C.soft, cursor: 'pointer', fontSize: 14 }} />
              </div>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
            <input placeholder="Días (ej. Lun-Vie)" value={newDia} onChange={e => setState({ newScheduleDia: e.target.value })} style={{ ...smallInput, flex: 1.4 }} />
            <input type="time" value={newIni} onChange={e => setState({ newScheduleInicio: e.target.value })} style={{ ...smallInput, flex: 1 }} />
            <input type="time" value={newFin} onChange={e => setState({ newScheduleFin: e.target.value })} style={{ ...smallInput, flex: 1 }} />
            <button onClick={addSchedule} aria-label="Agregar horario" style={{ padding: '7px 10px', border: 'none', borderRadius: 6, background: C.primary, color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}><i className="ri-add-line" /></button>
          </div>
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: 11, color: C.soft, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}><i className="ri-chat-3-line" />Vista previa de conversación</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 560, maxHeight: 360, overflowY: 'auto' }}>
          {(state.liderbotChat as ChatMsg[]).slice(-40).map((m, i) => (
            <div key={i} style={{ maxWidth: '75%', padding: '9px 12px', borderRadius: 10, fontSize: 12.5, lineHeight: 1.4, background: m.from === 'bot' ? '#16c98d1f' : '#6A5AE01f', color: C.text, alignSelf: m.from === 'bot' ? 'flex-start' : 'flex-end' }}>
              <div>{m.text}</div>
              <div style={{ fontSize: 9.5, color: C.soft, marginTop: 4 }}>{m.from === 'user' && m.usuario ? `${m.usuario} · ` : ''}{m.canal ? `${canalLabel[m.canal] || m.canal} · ` : ''}{m.time}</div>
            </div>
          ))}
        </div>
      </div>

      <ProbarLiderbot serverMode={!!state.serverMode} />

      <div style={{ ...card, marginTop: 16, overflowX: 'auto' }}>
        <div style={{ fontSize: 11, color: C.soft, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}><i className="ri-file-list-3-line" />Resumen de Atención</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead><tr>{['Fecha', 'Hora', 'Usuario', 'Canal', 'Motivo', 'Estado', 'Escalamiento'].map(h => <th key={h} style={thS}>{h}</th>)}</tr></thead>
          <tbody>
            {(state.attentionLog as Attention[]).map((r, i) => {
              const col = estadoColor(r.estado);
              return (
                <tr key={`${r.id}-${i}`} style={{ borderBottom: `1px solid ${C.border}` }}>
                  <td style={{ padding: 8 }}>{r.fecha}</td>
                  <td style={{ padding: 8 }}>{r.hora}</td>
                  <td style={{ padding: 8 }}>{r.usuario}</td>
                  <td style={{ padding: 8 }}>{r.canal ? canalLabel[r.canal] || r.canal : 'WhatsApp'}{r.ia ? <span style={{ color: C.success, fontSize: 10, marginLeft: 4 }}>IA</span> : null}</td>
                  <td style={{ padding: 8 }}>{r.motivo}</td>
                  <td style={{ padding: 8 }}><span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 600, background: tint(col), color: col }}>{r.estado}</span></td>
                  <td style={{ padding: 8 }}>
                    {r.escalado
                      ? <a href={telHref} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 9px', borderRadius: 6, background: tint(C.danger), color: C.danger, fontSize: 11, fontWeight: 600 }}><i className="ri-phone-fill" />Llamar Admin</a>
                      : <span style={{ color: C.soft, fontSize: 11 }}>—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

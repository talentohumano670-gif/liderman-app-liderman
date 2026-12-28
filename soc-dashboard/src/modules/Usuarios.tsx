import { useState } from 'react';
import type { CSSProperties, ChangeEvent } from 'react';
import { useApp, nextId } from '../store/AppStore';
import { modulesCatalog, perfilesCliente, perfilesLiderman } from '../lib/constants';
import { fileToDataUrl } from '../lib/files';
import { C, tint } from '../lib/theme';
import { card, btnPrimary } from '../components/ui';

type Tipo = 'liderman' | 'cliente';
interface User {
  id: number; tipo: Tipo; nombres: string; username: string; perfil: string; correo: string; permisos: string[];
  fechaCreacion: string; activo: boolean; credencialesEnviadas?: boolean; cedula?: string; telefono?: string; foto?: string;
}
interface UserForm {
  tipo: Tipo; nombres: string; cedula: string; password: string; correo: string;
  telefonoLiderman: string; telefonoLidermanVerificado: boolean; celularCliente: string; celularClienteVerificado: boolean;
  username: string; perfil: string; permisos: string[]; foto: string;
}

const emptyForm = (): UserForm => ({ tipo: 'liderman', nombres: '', cedula: '', password: '', correo: '', telefonoLiderman: '', telefonoLidermanVerificado: false, celularCliente: '', celularClienteVerificado: false, username: '', perfil: '', permisos: [], foto: '' });

const thS: CSSProperties = { textAlign: 'left', padding: 8, color: C.soft, fontSize: 10, textTransform: 'uppercase', borderBottom: `1px solid ${C.border}` };
const tdS: CSSProperties = { padding: '9px 8px' };
const lbl: CSSProperties = { fontSize: 11, color: C.soft };
const inp: CSSProperties = { width: '100%', padding: '8px 10px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 12, boxSizing: 'border-box' };
const pill = (color: string, extra: CSSProperties = {}): CSSProperties => ({ padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600, background: tint(color), color, ...extra });
const choice = (on: boolean, extra: CSSProperties): CSSProperties => ({ cursor: 'pointer', border: `1px solid ${on ? C.primary : C.border}`, background: on ? C.primary : C.bg, color: on ? '#fff' : C.soft, ...extra });

/** Róster Operativo — Liderman and client users, credentials delivery and module visibility. */
export default function Usuarios() {
  const { state, setState } = useApp();
  const users = (state.users || []) as User[];
  const [form, setForm] = useState<UserForm | null>(null);

  const toggleActivo = (id: number) => setState(s => ({ users: s.users.map((u: User) => u.id === id ? { ...u, activo: !u.activo } : u) }));

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-group-fill" style={{ color: C.primary }} />Usuarios y Agentes</h4>
        <button onClick={() => setForm(emptyForm())} style={btnPrimary}><i className="ri-add-line" style={{ marginRight: 4 }} />Crear Usuario</button>
      </div>
      <div style={{ ...card, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead><tr>{['Tipo', 'Nombres', 'Usuario', 'Perfil', 'Módulos Visibles', 'Credenciales', 'Creado', 'Estado'].map(h => <th key={h} style={thS}>{h}</th>)}</tr></thead>
          <tbody>
            {users.map(u => {
              const lid = u.tipo === 'liderman';
              return (
                <tr key={u.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                  <td style={tdS}><span style={pill(lid ? C.primary : C.success)}>{lid ? 'Liderman' : 'Cliente'}</span></td>
                  <td style={tdS}>{u.nombres}</td>
                  <td style={tdS}>{u.username}</td>
                  <td style={tdS}>{u.perfil}</td>
                  <td style={{ ...tdS, color: C.soft, fontSize: 11.5 }}>{u.permisos?.length ? u.permisos.join(', ') : 'Sin permisos asignados'}</td>
                  <td style={{ ...tdS, fontSize: 11, color: u.credencialesEnviadas ? C.success : C.soft, whiteSpace: 'nowrap' }}>
                    <i className={u.credencialesEnviadas ? 'ri-checkbox-circle-fill' : 'ri-close-circle-line'} style={{ marginRight: 4 }} />{u.credencialesEnviadas ? 'Enviadas' : 'No enviadas'}
                  </td>
                  <td style={{ ...tdS, color: C.soft, fontSize: 11.5 }}>{u.fechaCreacion}</td>
                  <td style={tdS}>
                    <span onClick={() => toggleActivo(u.id)} title="Cambiar estado" style={pill(u.activo ? C.success : C.danger, { padding: '3px 10px', fontSize: 11, cursor: 'pointer' })}>{u.activo ? 'Activo' : 'Desactivado'}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {form && <UserModal form={form} setForm={setForm} onClose={() => setForm(null)} onSave={nuevo => { setState(s => ({ users: [...s.users, { ...nuevo, id: nextId(s.users) }] })); setForm(null); }} />}
    </div>
  );
}

function UserModal({ form: f, setForm, onClose, onSave }: { form: UserForm; setForm: (f: UserForm) => void; onClose: () => void; onSave: (u: Omit<User, 'id'>) => void }) {
  const lid = f.tipo === 'liderman';
  const set = (patch: Partial<UserForm>) => setForm({ ...f, ...patch });
  const telValue = lid ? f.telefonoLiderman : f.celularCliente;
  const verified = lid ? f.telefonoLidermanVerificado : f.celularClienteVerificado;
  const setTel = (v: string) => set(lid ? { telefonoLiderman: v, telefonoLidermanVerificado: false } : { celularCliente: v, celularClienteVerificado: false });
  const confirmTel = () => set(lid ? { telefonoLidermanVerificado: !!f.telefonoLiderman.trim() } : { celularClienteVerificado: !!f.celularCliente.trim() });
  const togglePermiso = (m: string) => set({ permisos: f.permisos.includes(m) ? f.permisos.filter(x => x !== m) : [...f.permisos, m] });
  const onPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { try { set({ foto: await fileToDataUrl(file) }); } catch (e) { alert((e as Error).message); } }
  };
  const save = () => {
    if (!f.nombres.trim() || !f.username.trim()) return;
    onSave({
      tipo: f.tipo, nombres: f.nombres.trim(), username: f.username.trim(), perfil: f.perfil || '—', correo: f.correo, permisos: f.permisos,
      credencialesEnviadas: verified, fechaCreacion: new Date().toLocaleDateString('es-EC'), activo: true,
      ...(lid ? { cedula: f.cedula, telefono: f.telefonoLiderman, foto: f.foto || undefined } : { telefono: f.celularCliente }),
    });
  };
  const canSave = !!f.nombres.trim() && !!f.username.trim();

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 22, width: 460, maxWidth: '100%', maxHeight: '88vh', overflowY: 'auto', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h4 style={{ margin: 0, fontSize: 16 }}>Nuevo Usuario</h4>
          <i className="ri-close-line" onClick={onClose} style={{ cursor: 'pointer', color: C.soft, fontSize: 18 }} />
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          {(['liderman', 'cliente'] as Tipo[]).map(t => (
            <div key={t} onClick={() => f.tipo !== t && set({ tipo: t, perfil: '' })} style={choice(f.tipo === t, { flex: 1, padding: 8, textAlign: 'center', borderRadius: 8, fontSize: 12, fontWeight: 600 })}>
              {t === 'liderman' ? 'Usuario Liderman' : 'Usuario Cliente'}
            </div>
          ))}
        </div>

        <label style={lbl}>Nombres Completos</label>
        <input value={f.nombres} onChange={e => set({ nombres: e.target.value })} style={{ ...inp, margin: '4px 0 12px' }} />

        {lid && <>
          <label style={lbl}>Cédula</label>
          <input value={f.cedula} onChange={e => set({ cedula: e.target.value })} style={{ ...inp, margin: '4px 0 12px' }} />
        </>}

        <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 170 }}>
            <label style={lbl}>Correo</label>
            <input type="email" value={f.correo} onChange={e => set({ correo: e.target.value })} style={{ ...inp, marginTop: 4 }} />
          </div>
          <div style={{ flex: 1, minWidth: 170 }}>
            <label style={lbl}>{lid ? 'Teléfono' : 'Celular'}</label>
            <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
              <input value={telValue} onChange={e => setTel(e.target.value)} placeholder="+593 9..." style={{ ...inp, flex: 1, width: 'auto', minWidth: 0 }} />
              <button onClick={confirmTel} title="Confirmar número" style={{ padding: '0 12px', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 700, background: verified ? C.success : C.primary, color: '#fff' }}>
                <i className={verified ? 'ri-check-line' : 'ri-shield-check-line'} />
              </button>
            </div>
            <div style={{ fontSize: 10, marginTop: 4, color: verified ? C.success : C.soft }}>
              {verified ? 'Confirmado: se enviarán usuario y clave por SMS/WhatsApp al guardar' : 'Confirme el número para poder enviar las credenciales al guardar'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 170 }}>
            <label style={lbl}>Usuario Asignado</label>
            <input value={f.username} onChange={e => set({ username: e.target.value })} style={{ ...inp, marginTop: 4 }} />
          </div>
          <div style={{ flex: 1, minWidth: 170 }}>
            <label style={lbl}>Contraseña</label>
            <input type="password" autoComplete="new-password" value={f.password} onChange={e => set({ password: e.target.value })} style={{ ...inp, marginTop: 4 }} />
          </div>
        </div>

        <label style={lbl}>Perfil</label>
        <select value={f.perfil} onChange={e => set({ perfil: e.target.value })} style={{ ...inp, margin: '4px 0 12px' }}>
          <option value="">Seleccionar perfil</option>
          {(lid ? perfilesLiderman : perfilesCliente).map(p => <option key={p} value={p}>{p}</option>)}
        </select>

        {lid && <>
          <label style={lbl}>Fotografía del Personal</label>
          <label style={{ margin: '6px 0 14px', height: 110, borderRadius: 8, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px dashed ${C.border}`, background: C.card, cursor: 'pointer', color: C.soft, fontSize: 11.5, gap: 6 }}>
            {f.foto
              ? <img src={f.foto} alt="Foto del personal" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <><i className="ri-image-add-line" style={{ fontSize: 18 }} />Arrastra la foto del personal</>}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} style={{ display: 'none' }} />
          </label>
        </>}

        <label style={lbl}>Módulos que puede ver (solo lectura / reportería, sin edición)</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '6px 0 16px' }}>
          {modulesCatalog.map(m => (
            <span key={m} onClick={() => togglePermiso(m)} style={choice(f.permisos.includes(m), { padding: '5px 10px', borderRadius: 14, fontSize: 11 })}>{m}</span>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button onClick={onClose} style={{ padding: '8px 16px', border: `1px solid ${C.border}`, borderRadius: 8, background: 'transparent', color: C.soft, fontSize: 12, cursor: 'pointer' }}>Cancelar</button>
          <button onClick={save} disabled={!canSave} title={canSave ? undefined : 'Ingrese nombres y usuario asignado'} style={{ padding: '8px 16px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: canSave ? 'pointer' : 'not-allowed', opacity: canSave ? 1 : 0.6 }}>Guardar Usuario</button>
        </div>
      </div>
    </div>
  );
}

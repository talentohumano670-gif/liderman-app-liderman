import type { CSSProperties, ChangeEvent } from 'react';
import { useApp, nextId } from '../store/AppStore';
import { readSheetRows } from '../lib/files';
import { C } from '../lib/theme';
import { card } from '../components/ui';

type Prioridad = 'Alta' | 'Media' | 'Baja';
interface Subcat { id: number; nombre: string; prioridad: Prioridad }
interface Categoria { id: number; nombre: string; subcategorias: Subcat[] }
interface Area { id: number; nombre: string }

const ctl: CSSProperties = { padding: '7px 8px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, color: C.text, fontSize: 11.5, minWidth: 0, boxSizing: 'border-box' };
const addBtn: CSSProperties = { padding: '7px 10px', border: 'none', borderRadius: 6, background: C.primary, color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' };
const chip: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 6, background: C.border, color: C.soft };
const prioColor = (p: string) => (p === 'Alta' ? C.danger : p === 'Media' ? C.warning : C.success);

export function normalizePrioridad(raw: unknown): Prioridad {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v.startsWith('alt')) return 'Alta';
  if (v.startsWith('baj')) return 'Baja';
  return 'Media';
}

/** Catálogo de Incidencias — categories/subcategories (with priority) and areas used by the mobile app. */
export default function CatIncidencias() {
  const { state, setState } = useApp();
  const cats = (state.incCategorias || []) as Categoria[];
  const areas = (state.incAreas || []) as Area[];
  const newCat: string = state.newCatNombre || '';
  const newSubCatId: string = String(state.newSubcatCatId ?? '');
  const newSub: string = state.newSubcatNombre || '';
  const newPrio: string = state.newSubcatPrioridad || 'Media';
  const newArea: string = state.newAreaNombre || '';
  const allSubs = (list: Categoria[]) => list.flatMap(c => c.subcategorias);

  const addCategoria = () => {
    if (!newCat.trim()) return;
    setState(s => ({ incCategorias: [...s.incCategorias, { id: nextId(s.incCategorias), nombre: newCat.trim(), subcategorias: [] }], newCatNombre: '' }));
  };
  const addSubcategoria = () => {
    if (!newSubCatId || !newSub.trim()) return;
    setState(s => {
      const id = nextId(allSubs(s.incCategorias));
      return { incCategorias: s.incCategorias.map((c: Categoria) => c.id === Number(newSubCatId) ? { ...c, subcategorias: [...c.subcategorias, { id, nombre: newSub.trim(), prioridad: newPrio }] } : c), newSubcatNombre: '' };
    });
  };
  const addArea = () => {
    if (!newArea.trim()) return;
    setState(s => ({ incAreas: [...s.incAreas, { id: nextId(s.incAreas), nombre: newArea.trim() }], newAreaNombre: '' }));
  };
  const removeCategoria = (id: number) => setState(s => ({ incCategorias: s.incCategorias.filter((c: Categoria) => c.id !== id) }));
  const removeSub = (catId: number, subId: number) => setState(s => ({ incCategorias: s.incCategorias.map((c: Categoria) => c.id === catId ? { ...c, subcategorias: c.subcategorias.filter(x => x.id !== subId) } : c) }));
  const removeArea = (id: number) => setState(s => ({ incAreas: s.incAreas.filter((a: Area) => a.id !== id) }));

  /** Excel/CSV import: columns Categoría, Subcategoría, Prioridad (header names matched loosely). */
  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setState({ catImportError: '' });
    try {
      const rows = await readSheetRows(file);
      if (!rows.length) { setState({ catImportError: 'El archivo no tiene filas de datos.' }); return; }
      const headers = Object.keys(rows[0]);
      const lc = (h: string) => h.toLowerCase();
      const catKey = headers.find(h => lc(h).includes('categor') && !lc(h).includes('sub'));
      const subKey = headers.find(h => lc(h).includes('sub'));
      const prKey = headers.find(h => lc(h).includes('prior'));
      if (!catKey || !subKey) { setState({ catImportError: 'No se encontraron columnas de categoría/subcategoría reconocibles en el archivo.' }); return; }
      setState(s => {
        const list: Categoria[] = s.incCategorias.map((c: Categoria) => ({ ...c, subcategorias: [...c.subcategorias] }));
        let catId = nextId(list), subId = nextId(allSubs(list)), added = 0;
        for (const r of rows) {
          const catNombre = String(r[catKey] ?? '').trim();
          const subNombre = String(r[subKey] ?? '').trim();
          if (!catNombre || !subNombre) continue;
          let cat = list.find(c => c.nombre.toLowerCase() === catNombre.toLowerCase());
          if (!cat) { cat = { id: catId++, nombre: catNombre, subcategorias: [] }; list.push(cat); }
          cat.subcategorias.push({ id: subId++, nombre: subNombre, prioridad: prKey ? normalizePrioridad(r[prKey]) : 'Media' });
          added++;
        }
        if (!added) return { catImportError: 'No se pudieron leer filas válidas del archivo.' };
        return { incCategorias: list };
      });
    } catch {
      setState({ catImportError: 'No se pudo procesar el archivo.' });
    }
  };

  return (
    <div>
      <h4 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-list-settings-line" style={{ color: C.danger }} />Catálogo de Incidencias</h4>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 12, flexWrap: 'wrap' }}>
        <p style={{ margin: 0, fontSize: 12, color: C.soft, maxWidth: 520 }}>Estas categorías, subcategorías y áreas son las que verá el agente al reportar una incidencia desde el aplicativo móvil. La prioridad se asigna según la subcategoría elegida.</p>
        <label style={{ padding: '9px 12px', border: `1px solid ${C.border}`, borderRadius: 8, background: C.success, color: '#04231a', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          <i className="ri-upload-2-line" style={{ marginRight: 5 }} />Subir Excel
          <input type="file" accept=".csv,.xlsx,.xls" onChange={onImport} style={{ display: 'none' }} />
        </label>
      </div>
      {state.catImportError && (
        <div style={{ background: C.card, border: `1px solid ${C.danger}`, borderRadius: 8, padding: '10px 12px', fontSize: 11.5, color: C.danger, marginBottom: 14 }}>{state.catImportError}</div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16 }}>
        <div style={card}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Categorías y Subcategorías</div>
          {cats.map(c => (
            <div key={c.id} style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, padding: '10px 12px', marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700 }}>{c.nombre}</span>
                <i className="ri-delete-bin-line" onClick={() => removeCategoria(c.id)} title="Eliminar categoría" style={{ color: C.soft, cursor: 'pointer', fontSize: 13 }} />
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {c.subcategorias.map(sc => (
                  <span key={sc.id} style={{ ...chip, padding: '3px 4px 3px 8px', fontSize: 10.5 }}>
                    {sc.nombre}
                    <span style={{ padding: '1px 6px', borderRadius: 5, fontSize: 9.5, fontWeight: 700, background: prioColor(sc.prioridad), color: C.bg }}>{sc.prioridad}</span>
                    <i className="ri-close-line" onClick={() => removeSub(c.id, sc.id)} title="Eliminar subcategoría" style={{ cursor: 'pointer', fontSize: 12 }} />
                  </span>
                ))}
              </div>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <input value={newCat} onChange={e => setState({ newCatNombre: e.target.value })} onKeyDown={e => e.key === 'Enter' && addCategoria()} placeholder="Nueva categoría" style={{ ...ctl, flex: 1 }} />
            <button onClick={addCategoria} style={addBtn}>+</button>
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            <select value={newSubCatId} onChange={e => setState({ newSubcatCatId: e.target.value })} style={{ ...ctl, flex: 1 }}>
              <option value="">Categoría</option>
              {cats.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
            <input value={newSub} onChange={e => setState({ newSubcatNombre: e.target.value })} onKeyDown={e => e.key === 'Enter' && addSubcategoria()} placeholder="Nueva subcategoría" style={{ ...ctl, flex: 1.2 }} />
            <select value={newPrio} onChange={e => setState({ newSubcatPrioridad: e.target.value })} style={ctl}>
              <option value="Alta">Alta</option><option value="Media">Media</option><option value="Baja">Baja</option>
            </select>
            <button onClick={addSubcategoria} style={addBtn}>+</button>
          </div>
        </div>

        <div style={card}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Áreas de la Incidencia</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {areas.map(a => (
              <span key={a.id} style={{ ...chip, padding: '4px 6px 4px 10px', fontSize: 11 }}>{a.nombre}<i className="ri-close-line" onClick={() => removeArea(a.id)} title="Eliminar área" style={{ cursor: 'pointer', fontSize: 12 }} /></span>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input value={newArea} onChange={e => setState({ newAreaNombre: e.target.value })} onKeyDown={e => e.key === 'Enter' && addArea()} placeholder="Nueva área" style={{ ...ctl, flex: 1 }} />
            <button onClick={addArea} style={addBtn}>+</button>
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, margin: '18px 0 8px' }}>Departamentos</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {['Administrativa', 'Operativa'].map(d => <span key={d} style={{ padding: '4px 10px', borderRadius: 6, fontSize: 11, background: C.border, color: C.soft }}>{d}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}

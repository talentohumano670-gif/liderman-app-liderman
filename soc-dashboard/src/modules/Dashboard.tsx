import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import type { ApexOptions } from 'apexcharts';
import { useApp } from '../store/AppStore';
import { C, tint } from '../lib/theme';
import { card, input } from '../components/ui';
import { usePeople } from '../store/people';
import * as M from './A_metrics';
import { Chart } from '../components/Chart';

type Def = ApexOptions & { series: ApexOptions['series'] };
const radial = (v: number, color: string): Def => ({ series: [v], chart: { type: 'radialBar', height: 90, width: 90 }, colors: [color], plotOptions: { radialBar: { hollow: { size: '55%' }, dataLabels: { name: { show: false }, value: { fontSize: '13px', color: C.text, offsetY: 5 } } } } });

const subNavDefs = [
  { key: 'resumen', icon: 'ri-dashboard-3-line', label: 'Resumen Gerencial' },
  { key: 'visitantes', icon: 'ri-user-shared-line', label: 'Visitantes' },
  { key: 'vehicular', icon: 'ri-truck-line', label: 'Vehicular' },
  { key: 'incidencias', icon: 'ri-error-warning-line', label: 'Incidencias' },
  { key: 'asist-agentes', icon: 'ri-user-star-line', label: 'Asistencia Agentes' },
  { key: 'asist-personal', icon: 'ri-building-line', label: 'Asistencia Personal' },
  { key: 'rondas-agentes', icon: 'ri-route-line', label: 'Rondas Agentes' },
  { key: 'rondas-supervision', icon: 'ri-shield-user-line', label: 'Rondas Supervisores' },
];

const isSeries = (v: unknown): v is M.Series => !!v && typeof v === 'object' && 'series' in (v as object);
const isPie = (v: unknown): v is M.Pie => !!v && typeof v === 'object' && 'values' in (v as object);
const empty = (xs: number[]) => !xs.length || xs.every(x => !x);

/** Chart styling per sub-view, ported from the prototype's `chartDefs`; only the data comes from the metrics. */
function defFor(id: string, data: M.Series | M.Pie | number): Def {
  const radialBig = (color: string, label: string): Def => ({ series: [typeof data === 'number' ? data : 0], chart: { type: 'radialBar', height: 220 }, colors: [color], labels: [label] });
  const s = isSeries(data) ? data : null, p = isPie(data) ? data : null;
  switch (id) {
    case 'chart-visitantes-area': return { series: p!.values, chart: { type: 'donut', height: 220 }, labels: p!.labels };
    case 'chart-visitantes-hora': return { series: s!.series, chart: { type: 'line', height: 220 }, xaxis: { categories: s!.categories }, stroke: { curve: 'smooth' } };
    case 'chart-vehicular-flow': return { series: s!.series, chart: { type: 'bar', height: 220 }, xaxis: { categories: s!.categories }, colors: ['#6A5AE0', '#f6b93b'] };
    case 'chart-vehicular-empresas': return { series: p!.values, chart: { type: 'pie', height: 220 }, labels: p!.labels };
    case 'chart-incidencias-tipo': return { series: s!.series, chart: { type: 'bar', height: 220 }, plotOptions: { bar: { horizontal: true, borderRadius: 3 } }, xaxis: { categories: s!.categories } };
    case 'chart-incidencias-sla': return radialBig('#16c98d', 'SLA');
    case 'chart-asist-puesto': return { series: s!.series, chart: { type: 'bar', height: 220 }, xaxis: { categories: s!.categories }, yaxis: { max: 100 } };
    case 'chart-asist-cobertura': return radialBig('#6A5AE0', 'Cobertura');
    case 'chart-personal-aforo': return radialBig('#6A5AE0', 'Aforo');
    case 'chart-personal-contratistas': return { series: p!.values, chart: { type: 'donut', height: 220 }, labels: p!.labels };
    case 'chart-rondas-tags': return { series: s!.series, chart: { type: 'line', height: 220 }, xaxis: { categories: s!.categories }, colors: ['#16c98d'] };
    case 'chart-rondas-completion': return radialBig('#16c98d', 'Efectividad');
    case 'chart-sup-km': return { series: s!.series, chart: { type: 'bar', height: 220 }, xaxis: { categories: s!.categories }, colors: ['#6A5AE0'] };
    default: return radialBig('#f1556c', 'Cobertura');
  }
}

const subviewMeta: Record<string, { chart1Title: string; chart1Id: string; chart2Title: string; chart2Id: string }> = {
  visitantes: { chart1Title: 'Distribución por Área Visitada', chart1Id: 'chart-visitantes-area', chart2Title: 'Flujo de Ingresos por Horario', chart2Id: 'chart-visitantes-hora' },
  vehicular: { chart1Title: 'Ingresos vs Salidas (Últimos 7 días)', chart1Id: 'chart-vehicular-flow', chart2Title: 'Flota por Empresa Transportista', chart2Id: 'chart-vehicular-empresas' },
  incidencias: { chart1Title: 'Frecuencia por Categoría', chart1Id: 'chart-incidencias-tipo', chart2Title: `Cumplimiento de SLA de Revisión (<${M.SLA_MINUTES} min)`, chart2Id: 'chart-incidencias-sla' },
  'asist-agentes': { chart1Title: 'Puntualidad por Unidad', chart1Id: 'chart-asist-puesto', chart2Title: 'Cobertura de Puestos', chart2Id: 'chart-asist-cobertura' },
  'asist-personal': { chart1Title: 'Aforo Ocupado (personal activo)', chart1Id: 'chart-personal-aforo', chart2Title: 'Estado del Personal', chart2Id: 'chart-personal-contratistas' },
  'rondas-agentes': { chart1Title: 'Escaneos QR por Franja', chart1Id: 'chart-rondas-tags', chart2Title: 'Efectividad General de Rondas', chart2Id: 'chart-rondas-completion' },
  'rondas-supervision': { chart1Title: 'Kilometraje por Supervisor (GPS)', chart1Id: 'chart-sup-km', chart2Title: 'Unidades Supervisadas', chart2Id: 'chart-sup-audit' },
};

/** "Sin datos" overlay for a chart whose series are all zero. */
function ChartOrEmpty({ def, isEmpty }: { def: Def; isEmpty: boolean }) {
  if (isEmpty) return <div style={{ height: 160, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.soft, fontSize: 12 }}><i className="ri-bar-chart-line" style={{ marginRight: 6 }} />Sin datos para el período</div>;
  return <Chart def={def} />;
}
const dataEmpty = (d: M.Series | M.Pie | number) => (typeof d === 'number' ? false : isPie(d) ? empty(d.values) : empty(d.series.flatMap(x => x.data)));

const graphCaption: CSSProperties = { fontSize: 11, color: C.soft, marginBottom: 2 };
const graphTitle: CSSProperties = { fontSize: 13, fontWeight: 600, marginBottom: 10 };

function GraphCard({ title, children }: { title: string; children: React.ReactNode }) {
  return <div style={card}><div style={graphCaption}>Statistic Graph</div><div style={graphTitle}>{title}</div>{children}</div>;
}
function RadialCard({ value, color, text }: { value: number; color: string; text: string }) {
  return <div style={{ ...card, display: 'flex', gap: 12, alignItems: 'center' }}><div style={{ width: 80, flexShrink: 0 }}><Chart def={radial(value, color)} /></div><p style={{ fontSize: 11, color: C.soft, margin: 0 }}>{text}</p></div>;
}

/** Visión Estratégica: management summary + per-logbook analytics sub-views, computed from live data. */
export default function Dashboard() {
  const { state: s, setState } = useApp();
  const { people, geo } = usePeople();
  const sub: string = s.dashboardSubview || 'resumen';
  const clienteId: string = s.dashFiltroCliente || '';
  const period: M.Period = s.dashFiltroPeriodo || 'todo';
  const filter: M.Filter = { clienteId, period };
  const data = s as M.MetricsInput;

  const res = useMemo(() => (sub === 'resumen' ? M.resumen(data, filter, people) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sub, s, clienteId, period, people]);
  const view: M.Subview | null = useMemo(() => {
    switch (sub) {
      case 'visitantes': return M.visitantes(data, filter);
      case 'vehicular': return M.vehicular(data, filter);
      case 'incidencias': return M.incidenciasView(data, filter);
      case 'asist-agentes': return M.asistenciaAgentes(data, filter);
      case 'asist-personal': return M.asistenciaPersonal(data, filter);
      case 'rondas-agentes': return M.rondasAgentes(data, filter);
      case 'rondas-supervision': return M.rondasSupervision(data, filter, people.filter(p => p.role !== 'agentes').map(p => ({ name: p.name, points: geo[p.id] || [] })));
      default: return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub, s, clienteId, period, people, geo]);
  const meta = view ? subviewMeta[sub] : null;
  const gaugeValue = res?.slaRespuesta ?? 0;
  const maxSpec = Math.max(1, ...(res?.spectrum || [0]));

  const resumenDefs: Record<string, Def> | null = res && {
    // A radar needs 3+ axes; with fewer zones the same data is shown as grouped bars.
    radar: res.radar.categories.length >= 3
      ? { series: res.radar.series, chart: { type: 'radar', height: 210 }, xaxis: { categories: res.radar.categories }, colors: ['#f1556c', '#6A5AE0'], stroke: { width: 2 } }
      : { series: res.radar.series, chart: { type: 'bar', height: 210 }, xaxis: { categories: res.radar.categories }, colors: ['#f1556c', '#6A5AE0'], plotOptions: { bar: { columnWidth: '45%', borderRadius: 3 } } },
    dual: { series: res.novedades.series, chart: { type: 'bar', height: 180 }, xaxis: { categories: res.novedades.categories }, colors: ['#6A5AE0', '#16c98d'], plotOptions: { bar: { columnWidth: '55%', borderRadius: 3 } } },
    donut: { series: res.recursos.values, chart: { type: 'donut', height: 190 }, labels: res.recursos.labels, colors: ['#6A5AE0', '#f1556c', '#16c98d'], legend: { show: false } },
    spline: { series: res.flujo.series, chart: { type: 'area', height: 170 }, xaxis: { categories: res.flujo.categories }, colors: ['#6A5AE0'], stroke: { curve: 'smooth', width: 2 }, fill: { type: 'gradient', gradient: { opacityFrom: .4, opacityTo: 0 } } },
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-bar-chart-2-line" style={{ color: C.primary }} />Centro de Analítica y Dashboard de Bitácoras</h4>
        <span style={{ background: C.primary, padding: '4px 12px', borderRadius: 14, fontSize: 11, fontWeight: 700 }}><i className="ri-broadcast-fill" style={{ marginRight: 4 }} />TELEMETRÍA EN VIVO</span>
      </div>

      <div style={{ display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap', ...card, padding: '12px 16px', marginBottom: 16 }}>
        <select value={clienteId} onChange={e => setState({ dashFiltroCliente: e.target.value })} style={{ ...input, minWidth: 180 }} aria-label="Cliente">
          <option value="">Todos los clientes</option>
          {(s.clientes || []).map((c: M.Row) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <select value={period} onChange={e => setState({ dashFiltroPeriodo: e.target.value })} style={{ ...input, minWidth: 160 }} aria-label="Período">
          {M.PERIODS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
        </select>
        <span style={{ fontSize: 11, color: C.soft, marginLeft: 'auto' }}><i className="ri-information-line" style={{ marginRight: 4 }} />Indicadores calculados con las bitácoras registradas.</span>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 20 }}>
        {subNavDefs.map(n => {
          const active = sub === n.key;
          return (
            <button key={n.key} onClick={() => setState({ dashboardSubview: n.key })} style={{ padding: '8px 14px', borderRadius: 20, border: `1px solid ${active ? C.primary : C.border}`, background: active ? C.primary : C.card, color: active ? '#fff' : C.soft, fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}>
              <i className={n.icon} style={{ marginRight: 6 }} />{n.label}
            </button>
          );
        })}
      </div>

      {res && resumenDefs && (
        <div key={`resumen-${clienteId}-${period}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 16 }}>
          <GraphCard title="Cobertura por Sectores (rondas)"><ChartOrEmpty def={resumenDefs.radar} isEmpty={empty(res.radar.series.flatMap(x => x.data))} /></GraphCard>
          <GraphCard title="Novedades Horarias"><ChartOrEmpty def={resumenDefs.dual} isEmpty={empty(res.novedades.series.flatMap(x => x.data))} /></GraphCard>
          <GraphCard title="Puntos Críticos y Espectro">
            <table style={{ width: '100%', fontSize: 11, borderCollapse: 'collapse', marginBottom: 10 }}>
              <thead><tr style={{ color: C.soft }}><th style={{ textAlign: 'left', padding: 4 }}>PUNTO</th><th style={{ textAlign: 'right', padding: 4 }}>CHECK</th><th style={{ textAlign: 'right', padding: 4 }}>SLA</th></tr></thead>
              <tbody>
                {res.puntos.map((p, i) => (
                  <tr key={p.punto}><td style={{ padding: 4 }}>{p.punto}</td><td style={{ textAlign: 'right', padding: 4 }}>{p.checks}</td><td style={{ textAlign: 'right', padding: 4, color: i === 0 ? C.success : C.primary }}>{p.sla}</td></tr>
                ))}
                {!res.puntos.length && <tr><td colSpan={3} style={{ padding: 4, color: C.soft }}>Sin marcaciones en el período</td></tr>}
              </tbody>
            </table>
            <div style={{ display: 'flex', alignItems: 'end', gap: 3, height: 34 }} title="Actividad por franja de 90 minutos">
              {res.spectrum.map((v, i) => (
                <div key={i} style={{ width: 5, height: 4 + Math.round((v / maxSpec) * 30), background: C.primary, borderRadius: 2, transformOrigin: 'bottom', animation: v ? `eqBar ${0.6 + (i % 5) * 0.1}s ease-in-out infinite` : undefined, animationDelay: `${i * 0.05}s` }} />
              ))}
            </div>
          </GraphCard>
          <GraphCard title="Recursos Operativos"><ChartOrEmpty def={resumenDefs.donut} isEmpty={empty(res.recursos.values)} /></GraphCard>
          <GraphCard title={`Nivel de SLA de Respuesta (<${M.SLA_MINUTES} min)`}>
            <div style={{ position: 'relative', width: 160, height: 88, margin: '0 auto' }}>
              <svg viewBox="0 0 200 110" style={{ width: '100%' }}>
                <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#222c42" strokeWidth={14} strokeLinecap="round" />
                <path d="M 20 100 A 80 80 0 0 1 100 20" fill="none" stroke={C.primary} strokeWidth={14} strokeLinecap="round" />
                <path d="M 100 20 A 80 80 0 0 1 180 100" fill="none" stroke={C.primary} strokeWidth={14} strokeLinecap="round" />
              </svg>
              <div style={{ position: 'absolute', bottom: 10, left: '50%', width: 2, height: 60, background: C.text, transformOrigin: 'bottom center', transform: `rotate(${(gaugeValue / 100) * 180 - 90}deg)` }} />
            </div>
            <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 18, marginTop: 4 }}>{gaugeValue}%</div>
          </GraphCard>
          <GraphCard title="Flujo de Eventos 24h"><ChartOrEmpty def={resumenDefs.spline} isEmpty={empty(res.flujo.series[0].data)} /></GraphCard>
          <RadialCard value={res.cumplimientoRondas} color="#16c98d" text="Cumplimiento en puntos de ronda QR con geolocalización (marcados vs. planificados)." />
          <RadialCard value={res.hombreOperativo} color="#6A5AE0" text="Verificación de hombre operativo y reporte de enlace de voz en garita (revisados)." />
          <RadialCard value={res.alarmasAtendidas} color="#6A5AE0" text="Pánicos y alarmas atendidos sobre el total del período." />
        </div>
      )}

      {view && meta && (
        <div key={`${sub}-${clienteId}-${period}`}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 16, marginBottom: 16 }}>
            {view.kpis.map(k => (
              <div key={k.label} style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div><div style={{ fontSize: 22, fontWeight: 700 }}>{k.value}</div><div style={{ fontSize: 11, color: C.soft }}>{k.label}</div></div>
                <div style={{ width: 40, height: 40, borderRadius: 8, background: tint(k.color), display: 'flex', alignItems: 'center', justifyContent: 'center' }}><i className={k.icon} style={{ fontSize: 19, color: k.color }} /></div>
              </div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16 }}>
            <div style={card}><h5 style={{ margin: '0 0 10px', fontSize: 13 }}>{meta.chart1Title}</h5><ChartOrEmpty def={defFor(meta.chart1Id, view.chart1)} isEmpty={dataEmpty(view.chart1)} /></div>
            <div style={card}><h5 style={{ margin: '0 0 10px', fontSize: 13 }}>{meta.chart2Title}</h5><ChartOrEmpty def={defFor(meta.chart2Id, view.chart2)} isEmpty={dataEmpty(view.chart2)} /></div>
          </div>
          {view.feed && (
            <div style={{ ...card, marginTop: 16, overflowX: 'auto' }}>
              <h5 style={{ margin: '0 0 10px', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: C.danger, animation: 'pulseDot 1.4s infinite' }} />Transmisión en Tiempo Real</h5>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead><tr>{view.feed.columns.map(c => <th key={c} style={{ textAlign: 'left', padding: '6px 8px', color: C.soft, fontSize: 10, textTransform: 'uppercase', borderBottom: `1px solid ${C.border}` }}>{c}</th>)}</tr></thead>
                <tbody>
                  {view.feed.rows.map((r, i) => <tr key={i} style={{ borderBottom: `1px solid ${C.border}` }}>{r.map((v, j) => <td key={j} style={{ padding: '7px 8px' }}>{v}</td>)}</tr>)}
                  {!view.feed.rows.length && <tr><td colSpan={view.feed.columns.length} style={{ padding: '12px 8px', color: C.soft, textAlign: 'center' }}>Sin registros en el período</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

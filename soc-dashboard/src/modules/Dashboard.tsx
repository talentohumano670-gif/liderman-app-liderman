import type { CSSProperties } from 'react';
import type { ApexOptions } from 'apexcharts';
import { useApp } from '../store/AppStore';
import { C, tint } from '../lib/theme';
import { card } from '../components/ui';
import { Chart } from '../components/Chart';

type Def = ApexOptions & { series: ApexOptions['series'] };
const radial = (v: number, color: string): Def => ({ series: [v], chart: { type: 'radialBar', height: 90, width: 90 }, colors: [color], plotOptions: { radialBar: { hollow: { size: '55%' }, dataLabels: { name: { show: false }, value: { fontSize: '13px', color: C.text, offsetY: 5 } } } } });

/** Chart definitions ported verbatim from the prototype's `chartDefs`. */
const chartDefs: Record<string, Def> = {
  'chart-radar': { series: [{ name: 'Planificadas', data: [80, 90, 70, 85, 75] }, { name: 'Ejecutadas', data: [72, 84, 68, 80, 70] }], chart: { type: 'radar', height: 210 }, xaxis: { categories: ['Norte', 'Sur', 'Centro', 'Este', 'Oeste'] }, colors: ['#f1556c', '#6A5AE0'], stroke: { width: 2 } },
  'chart-dual-bar': { series: [{ name: 'Alertas', data: [4, 2, 8, 12, 9, 15, 6] }, { name: 'Respuesta', data: [3, 2, 6, 10, 7, 12, 5] }], chart: { type: 'bar', height: 180 }, xaxis: { categories: ['00h', '04h', '08h', '12h', '16h', '20h', '24h'] }, colors: ['#6A5AE0', '#6A5AE0'], plotOptions: { bar: { columnWidth: '55%', borderRadius: 3 } } },
  'chart-donut': { series: [65, 20, 15], chart: { type: 'donut', height: 190 }, labels: ['Agentes', 'Supervisores', 'Patrullas'], colors: ['#6A5AE0', '#f1556c', '#6A5AE0'], legend: { show: false } },
  'chart-spline-wave': { series: [{ name: 'Eventos', data: [5, 8, 6, 14, 20, 16, 10, 6] }], chart: { type: 'area', height: 170 }, xaxis: { categories: ['00', '03', '06', '09', '12', '15', '18', '21'] }, colors: ['#6A5AE0'], stroke: { curve: 'smooth', width: 2 }, fill: { type: 'gradient', gradient: { opacityFrom: .4, opacityTo: 0 } } },
  'radial-01': radial(94, '#16c98d'),
  'radial-02': radial(88, '#6A5AE0'),
  'radial-03': radial(99, '#6A5AE0'),
  'chart-visitantes-area': { series: [40, 30, 20, 10], chart: { type: 'donut', height: 220 }, labels: ['Oficinas', 'Data Center', 'Bodega', 'Azotea'] },
  'chart-visitantes-hora': { series: [{ name: 'Ingresos', data: [2, 4, 10, 14, 9, 6, 12, 5] }], chart: { type: 'line', height: 220 }, xaxis: { categories: ['8h', '9h', '10h', '11h', '12h', '13h', '14h', '15h'] }, stroke: { curve: 'smooth' } },
  'chart-vehicular-flow': { series: [{ name: 'Ingresos', data: [5, 8, 6, 9, 7, 10, 4] }, { name: 'Salidas', data: [4, 7, 5, 8, 7, 9, 4] }], chart: { type: 'bar', height: 220 }, xaxis: { categories: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] }, colors: ['#6A5AE0', '#f6b93b'] },
  'chart-vehicular-empresas': { series: [45, 30, 25], chart: { type: 'pie', height: 220 }, labels: ['Logística Favorita', 'Transportes Pesados', 'Climas del Guayas'] },
  'chart-incidencias-tipo': { series: [{ name: 'Incidencias', data: [12, 9, 7, 5, 3] }], chart: { type: 'bar', height: 220 }, plotOptions: { bar: { horizontal: true, borderRadius: 3 } }, xaxis: { categories: ['Accesos', 'Equipos', 'Vehicular', 'Perímetro', 'Otros'] } },
  'chart-incidencias-sla': { series: [94], chart: { type: 'radialBar', height: 220 }, colors: ['#16c98d'], labels: ['SLA'] },
  'chart-asist-puesto': { series: [{ name: 'Puntualidad', data: [98, 96, 100, 94, 97] }], chart: { type: 'bar', height: 220 }, xaxis: { categories: ['Garita 1', 'Garita 2', 'Bodega', 'Azotea', 'Andén'] } },
  'chart-asist-cobertura': { series: [100], chart: { type: 'radialBar', height: 220 }, colors: ['#6A5AE0'], labels: ['Cobertura'] },
  'chart-personal-aforo': { series: [68], chart: { type: 'radialBar', height: 220 }, colors: ['#6A5AE0'], labels: ['Aforo'] },
  'chart-personal-contratistas': { series: [142, 28], chart: { type: 'donut', height: 220 }, labels: ['Empleados', 'Contratistas'] },
  'chart-rondas-tags': { series: [{ name: 'Escaneos', data: [10, 22, 18, 30, 26, 14] }], chart: { type: 'line', height: 220 }, xaxis: { categories: ['0-4h', '4-8h', '8-12h', '12-16h', '16-20h', '20-24h'] }, colors: ['#16c98d'] },
  'chart-rondas-completion': { series: [96], chart: { type: 'radialBar', height: 220 }, colors: ['#16c98d'], labels: ['Efectividad'] },
  'chart-sup-km': { series: [{ name: 'Km', data: [62, 54, 71, 56] }], chart: { type: 'bar', height: 220 }, xaxis: { categories: ['Patrulla 1', 'Patrulla 2', 'Patrulla 3', 'Patrulla 4'] }, colors: ['#6A5AE0'] },
  'chart-sup-audit': { series: [99], chart: { type: 'radialBar', height: 220 }, colors: ['#f1556c'], labels: ['Auditoría'] },
};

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

interface Kpi { value: string | number; label: string; icon: string; color: string }
interface Subview { kpis: Kpi[]; chart1Title: string; chart1Id: string; chart2Title: string; chart2Id: string; feed: { columns: string[]; rows: string[][] } | null }

const subviewData: Record<string, Subview> = {
  visitantes: { kpis: [{ value: 48, label: 'Visitantes Hoy', icon: 'ri-user-shared-line', color: '#6A5AE0' }, { value: 14, label: 'Activos en Instalaciones', icon: 'ri-user-location-line', color: '#16c98d' }, { value: '45 min', label: 'Tiempo Promedio Estadía', icon: 'ri-time-line', color: '#f6b93b' }, { value: '98.5%', label: 'Identificación Validada', icon: 'ri-shield-check-line', color: '#6A5AE0' }], chart1Title: 'Distribución por Área Visitada', chart1Id: 'chart-visitantes-area', chart2Title: 'Flujo de Ingresos por Horario', chart2Id: 'chart-visitantes-hora',
    feed: { columns: ['Hora', 'Visitante', 'Empresa', 'Área', 'Estado'], rows: [['13:15', 'Ing. Marcelo Paredes', 'Cisco Systems Ecuador', 'Data Center', 'En Sede'], ['11:00', 'Carlos Manuel Rivas', 'Climas del Guayas', 'Azotea / Chiller', 'Salida Registrada'], ['13:20', 'Wilmer Santos', 'Transportes Pesados', 'Andén 03', 'En Sede']] } },
  vehicular: { kpis: [{ value: 34, label: 'Vehículos Ingresados', icon: 'ri-truck-line', color: '#6A5AE0' }, { value: 12, label: 'Vehículos en Patio', icon: 'ri-parking-box-line', color: '#f6b93b' }, { value: '100%', label: 'Sellos y Precintos OK', icon: 'ri-lock-2-line', color: '#16c98d' }, { value: '32 min', label: 'Tiempo Promedio Carga', icon: 'ri-timer-line', color: '#6A5AE0' }], chart1Title: 'Ingresos vs Salidas (Semana)', chart1Id: 'chart-vehicular-flow', chart2Title: 'Flota por Empresa Transportista', chart2Id: 'chart-vehicular-empresas',
    feed: { columns: ['Placa', 'Tipo', 'Conductor', 'Empresa', 'Estado'], rows: [['GSX-4589', 'Camión Pesado 18T', 'Juan Carlos Veloz', 'Logística Favorita', 'En Patio'], ['PCD-9012', 'Cabezal Contenedor', 'Wilmer Santos', 'Transportes Pesados Gye', 'En Patio'], ['GBL-8821', 'Furgoneta Técnica', 'Carlos Rivas', 'Climas del Guayas', 'Salida OK']] } },
  incidencias: { kpis: [{ value: 36, label: 'Incidencias Mes', icon: 'ri-error-warning-line', color: '#6A5AE0' }, { value: 3, label: 'Alta Prioridad', icon: 'ri-alarm-warning-line', color: '#f1556c' }, { value: '14 min', label: 'Tiempo Medio de Respuesta', icon: 'ri-timer-flash-line', color: '#f6b93b' }, { value: '94.4%', label: 'Resueltas y Concluidas', icon: 'ri-checkbox-circle-line', color: '#16c98d' }], chart1Title: 'Frecuencia por Categoría', chart1Id: 'chart-incidencias-tipo', chart2Title: 'Cumplimiento de SLA (<18 min)', chart2Id: 'chart-incidencias-sla', feed: null },
  'asist-agentes': { kpis: [{ value: '100%', label: 'Cobertura de Puestos', icon: 'ri-shield-check-line', color: '#16c98d' }, { value: 53, label: 'Agentes Activos en Turno', icon: 'ri-user-star-line', color: '#6A5AE0' }, { value: '97.8%', label: 'Puntualidad en Relevo', icon: 'ri-time-line', color: '#6A5AE0' }, { value: 0, label: 'Puestos Descubiertos', icon: 'ri-checkbox-circle-fill', color: '#16c98d' }], chart1Title: 'Puntualidad por Punto de Control', chart1Id: 'chart-asist-puesto', chart2Title: 'Cobertura Operacional 24/7', chart2Id: 'chart-asist-cobertura', feed: null },
  'asist-personal': { kpis: [{ value: 142, label: 'Personal en Sede Hoy', icon: 'ri-building-line', color: '#16c98d' }, { value: 28, label: 'Contratistas Técnicos', icon: 'ri-tools-line', color: '#f6b93b' }, { value: '68%', label: 'Aforo Total Ocupado', icon: 'ri-pie-chart-line', color: '#6A5AE0' }, { value: '100%', label: 'Torniquetes Operativos', icon: 'ri-fingerprint-line', color: '#6A5AE0' }], chart1Title: 'Medidor de Aforo Máximo', chart1Id: 'chart-personal-aforo', chart2Title: 'Empleados vs Contratistas', chart2Id: 'chart-personal-contratistas', feed: null },
  'rondas-agentes': { kpis: [{ value: 128, label: 'Rondas Planificadas', icon: 'ri-route-line', color: '#6A5AE0' }, { value: '96.2%', label: 'Tags NFC Marcados', icon: 'ri-qr-code-line', color: '#16c98d' }, { value: '100%', label: 'Geocerca Validada GPS', icon: 'ri-map-pin-2-line', color: '#6A5AE0' }, { value: 0, label: 'Alertas de Omisión', icon: 'ri-checkbox-circle-fill', color: '#16c98d' }], chart1Title: 'Escaneos NFC/QR por Franja', chart1Id: 'chart-rondas-tags', chart2Title: 'Efectividad General de Rondas', chart2Id: 'chart-rondas-completion', feed: null },
  'rondas-supervision': { kpis: [{ value: 24, label: 'Inspecciones Físicas Hoy', icon: 'ri-shield-user-line', color: '#6A5AE0' }, { value: '243 km', label: 'Recorridos en Patrulla', icon: 'ri-car-line', color: '#6A5AE0' }, { value: '98.8%', label: 'Calificación de Auditoría', icon: 'ri-star-line', color: '#16c98d' }, { value: '100%', label: 'Puntos Críticos Cubiertos', icon: 'ri-check-double-line', color: '#6A5AE0' }], chart1Title: 'Kilometraje por Patrulla', chart1Id: 'chart-sup-km', chart2Title: 'Índice de Cumplimiento de Auditorías', chart2Id: 'chart-sup-audit', feed: null },
};

const graphCaption: CSSProperties = { fontSize: 11, color: C.soft, marginBottom: 2 };
const graphTitle: CSSProperties = { fontSize: 13, fontWeight: 600, marginBottom: 10 };

function GraphCard({ title, children }: { title: string; children: React.ReactNode }) {
  return <div style={card}><div style={graphCaption}>Statistic Graph</div><div style={graphTitle}>{title}</div>{children}</div>;
}
function RadialCard({ id, text }: { id: string; text: string }) {
  return <div style={{ ...card, display: 'flex', gap: 12, alignItems: 'center' }}><div style={{ width: 80, flexShrink: 0 }}><Chart def={chartDefs[id]} /></div><p style={{ fontSize: 11, color: C.soft, margin: 0 }}>{text}</p></div>;
}

/** Visión Estratégica: management summary + per-logbook analytics sub-views. */
export default function Dashboard() {
  const { state: s, setState } = useApp();
  const sub: string = s.dashboardSubview || 'resumen';
  const gaugeValue: number = s.gaugeValue ?? 94;
  const meta = sub !== 'resumen' ? subviewData[sub] : null;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-bar-chart-2-line" style={{ color: C.primary }} />Centro de Analítica y Dashboard de Bitácoras</h4>
        <span style={{ background: C.primary, padding: '4px 12px', borderRadius: 14, fontSize: 11, fontWeight: 700 }}><i className="ri-broadcast-fill" style={{ marginRight: 4 }} />TELEMETRÍA EN VIVO</span>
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

      {sub === 'resumen' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 16 }}>
          <GraphCard title="Cobertura por Sectores"><Chart def={chartDefs['chart-radar']} /></GraphCard>
          <GraphCard title="Novedades Horarias"><Chart def={chartDefs['chart-dual-bar']} /></GraphCard>
          <GraphCard title="Puntos Críticos y Espectro">
            <table style={{ width: '100%', fontSize: 11, borderCollapse: 'collapse', marginBottom: 10 }}>
              <thead><tr style={{ color: C.soft }}><th style={{ textAlign: 'left', padding: 4 }}>PUNTO</th><th style={{ textAlign: 'right', padding: 4 }}>CHECK</th><th style={{ textAlign: 'right', padding: 4 }}>SLA</th></tr></thead>
              <tbody>
                <tr><td style={{ padding: 4 }}>Garita Principal Gye</td><td style={{ textAlign: 'right', padding: 4 }}>21</td><td style={{ textAlign: 'right', padding: 4, color: C.success }}>238.7k</td></tr>
                <tr><td style={{ padding: 4 }}>Bóveda Samborondón</td><td style={{ textAlign: 'right', padding: 4 }}>5</td><td style={{ textAlign: 'right', padding: 4, color: C.primary }}>101k</td></tr>
              </tbody>
            </table>
            <div style={{ display: 'flex', alignItems: 'end', gap: 3, height: 34 }}>
              {Array.from({ length: 16 }, (_, i) => (
                <div key={i} style={{ width: 5, height: 14 + ((i * 7) % 20), background: C.primary, borderRadius: 2, transformOrigin: 'bottom', animation: `eqBar ${0.6 + (i % 5) * 0.1}s ease-in-out infinite`, animationDelay: `${i * 0.05}s` }} />
              ))}
            </div>
          </GraphCard>
          <GraphCard title="Recursos Operativos"><Chart def={chartDefs['chart-donut']} /></GraphCard>
          <GraphCard title="Nivel de SLA de Respuesta">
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
          <GraphCard title="Flujo de Eventos 24h"><Chart def={chartDefs['chart-spline-wave']} /></GraphCard>
          <RadialCard id="radial-01" text="Cumplimiento en puntos de ronda NFC/QR con geolocalización satelital." />
          <RadialCard id="radial-02" text="Verificación de hombre operativo y reporte de enlace de voz en garita." />
          <RadialCard id="radial-03" text="Pánicos y alarmas gestionadas dentro del SLA (<60s)." />
        </div>
      )}

      {meta && (
        <div key={sub}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 16, marginBottom: 16 }}>
            {meta.kpis.map(k => (
              <div key={k.label} style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div><div style={{ fontSize: 22, fontWeight: 700 }}>{k.value}</div><div style={{ fontSize: 11, color: C.soft }}>{k.label}</div></div>
                <div style={{ width: 40, height: 40, borderRadius: 8, background: tint(k.color), display: 'flex', alignItems: 'center', justifyContent: 'center' }}><i className={k.icon} style={{ fontSize: 19, color: k.color }} /></div>
              </div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16 }}>
            <div style={card}><h5 style={{ margin: '0 0 10px', fontSize: 13 }}>{meta.chart1Title}</h5><Chart def={chartDefs[meta.chart1Id]} /></div>
            <div style={card}><h5 style={{ margin: '0 0 10px', fontSize: 13 }}>{meta.chart2Title}</h5><Chart def={chartDefs[meta.chart2Id]} /></div>
          </div>
          {meta.feed && (
            <div style={{ ...card, marginTop: 16, overflowX: 'auto' }}>
              <h5 style={{ margin: '0 0 10px', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: C.danger, animation: 'pulseDot 1.4s infinite' }} />Transmisión en Tiempo Real</h5>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead><tr>{meta.feed.columns.map(c => <th key={c} style={{ textAlign: 'left', padding: '6px 8px', color: C.soft, fontSize: 10, textTransform: 'uppercase', borderBottom: `1px solid ${C.border}` }}>{c}</th>)}</tr></thead>
                <tbody>{meta.feed.rows.map((r, i) => <tr key={i} style={{ borderBottom: `1px solid ${C.border}` }}>{r.map((v, j) => <td key={j} style={{ padding: '7px 8px' }}>{v}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import ReactApexChart from 'react-apexcharts';
import type { ApexOptions } from 'apexcharts';

const COLORS = ['#6A5AE0', '#6A5AE0', '#16c98d', '#f6b93b', '#6A5AE0', '#f1556c'];

/** Base dark theme shared by every chart in the prototype (`baseChart`). */
export const baseChart: ApexOptions = {
  chart: { background: 'transparent', foreColor: '#B9B0FF', toolbar: { show: false } },
  grid: { borderColor: '#3C2C85' },
  colors: COLORS,
  dataLabels: { enabled: false },
  legend: { labels: { colors: '#B9B0FF' } },
  theme: { mode: 'dark' },
  tooltip: { theme: 'dark' },
};

type ChartType = 'line' | 'area' | 'bar' | 'pie' | 'donut' | 'radialBar' | 'radar';

/** ApexCharts wrapper: pass the prototype's chart definition (`{ series, chart: { type, height }, ... }`). */
export function Chart({ def }: { def: ApexOptions & { series: ApexOptions['series'] } }) {
  const type = (def.chart?.type || 'line') as ChartType;
  const options: ApexOptions = { ...baseChart, ...def, chart: { ...baseChart.chart, ...def.chart } };
  return <ReactApexChart options={options} series={def.series} type={type} height={def.chart?.height} width={def.chart?.width} />;
}

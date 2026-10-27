import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import { useT } from '../../i18n';
import ChartCard from './ChartCard';
import { AXIS_TICK, TOOLTIP_STYLE, truncate } from './chartTheme';

/**
 * Ustunli diagramma (vertikal ustunlar) yoki gorizontal (layout="horizontal-bars": uzun nomlar uchun).
 * Har ustun ustida qiymat yozuvi bor (rangga tayanmaslik), grafik ostida jadval muqobili.
 *
 * data: [{ name, value, ...extra }], valueLabel — jadval ustuni nomi ("Urinishlar", "O'rtacha, %").
 * max — qiymat o'qining yuqori chegarasi (masalan foiz uchun 100).
 * data[i].fill — shu ustun uchun alohida rang (masalan qiyinlik darajasi); ma'no baribir qiymat yozuvi va jadvalda matn bilan beriladi.
 */
export default function BarChartCard({
  title,
  description,
  data,
  valueLabel,
  nameLabel,
  unit = '',
  color = 'var(--chart-1)',
  layout = 'columns',
  max,
  emptyText,
  hasData,
  extraColumns = [],
}) {
  const t = useT();
  const reduced = usePrefersReducedMotion();
  const valueHeader = valueLabel ?? t('common.chart.valueDefault');
  const nameHeader = nameLabel ?? t('common.chart.nameDefault');
  const horizontal = layout === 'horizontal-bars';
  const anyValue = hasData ?? data.some((d) => d.value > 0);
  const unitText = unit ? `${unit}` : '';
  const fmt = (v) => `${v}${unitText}`;

  const summary = `${title}. ${data.map((d) => `${d.name}: ${fmt(d.value)}`).join('; ')}.`;
  // Gorizontal ustunlar: har bir qatorga ~34px
  const height = horizontal ? Math.max(180, data.length * 34 + 40) : 260;

  return (
    <ChartCard
      title={title}
      description={description}
      summary={summary}
      empty={data.length === 0 || !anyValue}
      emptyText={emptyText}
      table={{
        columns: [{ key: 'name', header: nameHeader }, { key: 'value', header: valueHeader, align: 'right' }, ...extraColumns],
        rows: data.map((d, i) => ({ ...d, id: d.id ?? `${d.name}-${i}`, value: fmt(d.value) })),
      }}
    >
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 320, height }}>
          <BarChart
            data={data}
            layout={horizontal ? 'vertical' : 'horizontal'}
            margin={{ top: 22, right: horizontal ? 44 : 12, left: horizontal ? 4 : -12, bottom: 4 }}
            accessibilityLayer={false}
          >
            <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={!horizontal} horizontal={horizontal ? false : true} />
            {horizontal ? (
              <>
                <XAxis type="number" domain={[0, max ?? 'auto']} tick={AXIS_TICK} stroke="var(--chart-grid)" allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={118} tick={AXIS_TICK} stroke="var(--chart-grid)" tickFormatter={(v) => truncate(v, 18)} interval={0} />
              </>
            ) : (
              <>
                <XAxis dataKey="name" tick={AXIS_TICK} stroke="var(--chart-grid)" interval={0} tickFormatter={(v) => truncate(v, 12)} />
                <YAxis tick={AXIS_TICK} stroke="var(--chart-grid)" allowDecimals={false} domain={[0, max ?? 'auto']} />
              </>
            )}
            <Tooltip {...TOOLTIP_STYLE} formatter={(value) => [fmt(value), valueHeader]} />
            <Bar dataKey="value" fill={color} radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} maxBarSize={44} isAnimationActive={!reduced}>
              {data.map((d, i) => (d.fill ? <Cell key={d.id ?? `${d.name}-${i}`} fill={d.fill} /> : null))}
              <LabelList dataKey="value" position={horizontal ? 'right' : 'top'} formatter={fmt} fill="var(--text)" fontSize={12} fontWeight={600} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import { useT } from '../../i18n';
import ChartCard from './ChartCard';
import { CHART_COLORS, TOOLTIP_STYLE, percentOf } from './chartTheme';

/**
 * Halqa (donut) diagramma + legend. Rang bilan birga HAR segment uchun nom, qiymat va foiz matn sifatida
 * legendda beriladi (rangga tayanmaslik, WCAG 1.4.1).
 * data: [{ name, value }]
 */
export default function DonutChart({ title, description, data, unit = '', emptyText }) {
  const t = useT();
  const reduced = usePrefersReducedMotion();
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const colored = data.map((d, i) => ({ ...d, color: CHART_COLORS[i % CHART_COLORS.length] }));
  const plotted = colored.filter((d) => d.value > 0);
  const unitText = unit ? ` ${unit}` : '';

  const summary = t('common.chart.donutSummary', {
    title,
    total,
    unit: unitText,
    items: colored.map((d) => t('common.chart.donutItem', { name: d.name, value: d.value, unit: unitText, percent: percentOf(d.value, total) })).join('; '),
  });

  return (
    <ChartCard
      title={title}
      description={description}
      summary={summary}
      empty={total === 0}
      emptyText={emptyText}
      table={{
        columns: [
          { key: 'name', header: t('common.chart.nameDefault') },
          { key: 'value', header: t('common.chart.countCol'), align: 'right' },
          { key: 'percent', header: t('common.chart.shareCol'), align: 'right' },
        ],
        rows: colored.map((d) => ({ id: d.name, name: d.name, value: d.value, percent: `${percentOf(d.value, total)}%` })),
      }}
    >
      <div className="donut">
        <div className="donut__plot" aria-hidden="true">
          <ResponsiveContainer width="100%" height={200} initialDimension={{ width: 200, height: 200 }}>
            <PieChart accessibilityLayer={false}>
              <Pie
                data={plotted}
                dataKey="value"
                nameKey="name"
                innerRadius={52}
                outerRadius={88}
                paddingAngle={plotted.length > 1 ? 2 : 0}
                stroke="var(--surface-solid)"
                strokeWidth={2}
                isAnimationActive={!reduced}
                rootTabIndex={-1}
              >
                {plotted.map((d) => (
                  <Cell key={d.name} fill={d.color} />
                ))}
              </Pie>
              <Tooltip {...TOOLTIP_STYLE} formatter={(value, name) => [`${value}${unitText}`, name]} />
            </PieChart>
          </ResponsiveContainer>
          <div className="donut__center">
            <strong>{total}</strong>
            <span>{t('common.chart.total')}</span>
          </div>
        </div>
        <ul className="legend" aria-hidden="true">
          {colored.map((d) => (
            <li key={d.name} className="legend__item">
              <span className="legend__swatch" style={{ background: d.color }} />
              <span className="legend__name">{d.name}</span>
              <span className="legend__value">
                {d.value} <small>({percentOf(d.value, total)}%)</small>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  );
}

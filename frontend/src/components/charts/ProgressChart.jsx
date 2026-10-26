import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import { progressSummary } from '../../utils/studentResults';
import { useT } from '../../i18n';
import ChartCard from './ChartCard';
import { AXIS_TICK, TOOLTIP_STYLE } from './chartTheme';


/**
 * O'quvchi progressi: urinishlar bo'yicha foiz dinamikasi (chiziqli grafik).
 * points: [{ id, name (DD.MM), date, percentage, test, attempt }] — vaqt bo'yicha o'sish tartibida (qarang `progressPoints`).
 * Kamida 2 nuqta bo'lmasa grafik o'rniga tushuntirish. Jadval muqobili va aria-label — ChartCard'da.
 */
export default function ProgressChart({ title, description, points }) {
  const t = useT();
  const reduced = usePrefersReducedMotion();
  const enough = points.length >= 2;

  return (
    <ChartCard
      title={title ?? t('results.chart.title')}
      description={description}
      summary={progressSummary(points)}
      empty={!enough}
      emptyText={t('results.chart.needTwo')}
      table={{
        columns: [
          { key: 'date', header: t('results.chart.colDate') },
          { key: 'test', header: t('results.chart.colTest') },
          { key: 'attempt', header: t('results.chart.colAttempt'), align: 'right' },
          { key: 'percent', header: t('results.chart.colResult'), align: 'right' },
        ],
        rows: points.map((p) => ({ id: p.id, date: p.date, test: p.test, attempt: t('results.attemptNo', { n: p.attempt }), percent: `${p.percentage}%` })),
      }}
    >
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={260} initialDimension={{ width: 320, height: 260 }}>
          <LineChart data={points} margin={{ top: 16, right: 16, left: 0, bottom: 4 }} accessibilityLayer={false}>
            <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
            <XAxis dataKey="name" tick={AXIS_TICK} stroke="var(--chart-grid)" minTickGap={18} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={AXIS_TICK} stroke="var(--chart-grid)" tickFormatter={(v) => `${v}%`} width={44} />
            <Tooltip
              {...TOOLTIP_STYLE}
              cursor={{ stroke: 'var(--chart-grid)' }}
              labelFormatter={(_, payload) => {
                const p = payload?.[0]?.payload;
                return p ? `${p.date} · ${p.test}, ${t('results.attemptNo', { n: p.attempt })}` : '';
              }}
              formatter={(value) => [`${value}%`, t('results.chart.colResult')]}
            />
            <Line
              type="monotone"
              dataKey="percentage"
              stroke="var(--chart-1)"
              strokeWidth={2.5}
              dot={{ r: 4, fill: 'var(--chart-1)', stroke: 'var(--surface-solid)', strokeWidth: 2 }}
              activeDot={{ r: 6 }}
              isAnimationActive={!reduced}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

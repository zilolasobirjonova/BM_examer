// Grafik ranglari CSS o'zgaruvchilardan (index.css: --chart-N) olinadi — dark/light avtomatik almashadi.
export const CHART_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
];

export const AXIS_TICK = { fill: 'var(--text-muted)', fontSize: 12 };

export const TOOLTIP_STYLE = {
  contentStyle: {
    background: 'var(--surface-solid)',
    border: '1px solid var(--border-strong)',
    borderRadius: 10,
    color: 'var(--text)',
    fontSize: 13,
  },
  labelStyle: { color: 'var(--text)', fontWeight: 600 },
  itemStyle: { color: 'var(--text)' },
  cursor: { fill: 'var(--surface-hover)' },
};

export function percentOf(value, total) {
  return total > 0 ? Math.round((value / total) * 1000) / 10 : 0;
}

/** Uzun nomni qisqartiradi (o'qdagi yorliq uchun; to'liq nom jadvalda bor). */
export function truncate(text, max = 18) {
  const s = String(text ?? '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

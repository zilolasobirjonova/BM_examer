import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BarChartCard from './BarChartCard';
import ChartCard from './ChartCard';
import DonutChart from './DonutChart';
import { percentOf, truncate } from './chartTheme';
import { axeViolations, formatViolations } from '../../test/axe';

const ROLES = [
  { name: 'Administrator', value: 1 },
  { name: "O'qituvchi", value: 3 },
  { name: "O'quvchi", value: 6 },
];

describe('chartTheme', () => {
  it('percentOf va truncate', () => {
    expect(percentOf(1, 4)).toBe(25);
    expect(percentOf(1, 3)).toBe(33.3);
    expect(percentOf(1, 0)).toBe(0);
    expect(truncate('Juda uzun test nomi shu yerda', 10)).toBe('Juda uzun…');
    expect(truncate('Qisqa', 10)).toBe('Qisqa');
  });
});

describe('DonutChart', () => {
  it('figure + figcaption, grafik role=img va aria-label da barcha qiymatlar', () => {
    render(<DonutChart title="Rollar taqsimoti" unit="ta" data={ROLES} />);
    const fig = screen.getByRole('figure', { name: /rollar taqsimoti/i });
    const img = within(fig).getByRole('img');
    const label = img.getAttribute('aria-label');
    expect(label).toContain('Jami 10 ta');
    expect(label).toContain("Administrator — 1 ta (10%)");
    expect(label).toContain("O'quvchi — 6 ta (60%)");
  });

  it('legend nom, qiymat va foizni matn sifatida beradi (faqat rangga tayanmaydi)', () => {
    render(<DonutChart title="Rollar" data={ROLES} />);
    expect(screen.getByText("O'qituvchi")).toBeInTheDocument();
    expect(screen.getByText('(30%)')).toBeInTheDocument();
  });

  it('"Jadval ko‘rinishi" tugmasi jadval muqobilini ko‘rsatadi va qaytaradi', async () => {
    render(<DonutChart title="Rollar" data={ROLES} />);
    const toggle = screen.getByRole('button', { name: /jadval ko'rinishi/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const table = screen.getByRole('table', { name: 'Rollar' });
    expect(within(table).getByRole('row', { name: /o'quvchi 6 60%/i })).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    await userEvent.click(toggle);
    expect(screen.getByRole('img')).toBeInTheDocument();
  });

  it('hamma qiymat 0 bo‘lsa — bo‘sh holat, jadval tugmasi yo‘q', () => {
    render(<DonutChart title="Rollar" data={ROLES.map((r) => ({ ...r, value: 0 }))} emptyText="Ma'lumot yo'q" />);
    expect(screen.getByText("Ma'lumot yo'q")).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('BarChartCard', () => {
  const data = [
    { name: '0-20%', value: 0 },
    { name: '20-40%', value: 2 },
    { name: '80-100%', value: 5 },
  ];

  it('aria-label barcha ustunlar qiymatini sanaydi', () => {
    render(<BarChartCard title="Ball taqsimoti" data={data} valueLabel="Urinishlar" />);
    const label = screen.getByRole('img').getAttribute('aria-label');
    expect(label).toContain('0-20%: 0');
    expect(label).toContain('80-100%: 5');
  });

  it('jadval ko‘rinishi: ustun sarlavhalari va qiymatlar (unit bilan)', async () => {
    render(<BarChartCard title="O'rtacha" data={[{ name: 'Test A', value: 80 }]} unit="%" valueLabel="O'rtacha, %" nameLabel="Test" max={100} />);
    await userEvent.click(screen.getByRole('button', { name: /jadval/i }));
    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Test' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: '80%' })).toBeInTheDocument();
  });

  it('ma‘lumot bo‘sh yoki hammasi 0 bo‘lsa — bo‘sh holat', () => {
    const { rerender } = render(<BarChartCard title="Ball" data={[]} emptyText="Hali urinishlar yo'q" />);
    expect(screen.getByText("Hali urinishlar yo'q")).toBeInTheDocument();
    rerender(<BarChartCard title="Ball" data={data.map((d) => ({ ...d, value: 0 }))} emptyText="Hali urinishlar yo'q" />);
    expect(screen.getByText("Hali urinishlar yo'q")).toBeInTheDocument();
  });

  it('hasData=false bo‘lsa qiymatlar bo‘lsa ham bo‘sh holat', () => {
    render(<BarChartCard title="Ball" data={data} hasData={false} emptyText="Bo'sh" />);
    expect(screen.getByText("Bo'sh")).toBeInTheDocument();
  });

  it('gorizontal ustunlar (layout) xatosiz chiziladi', () => {
    const { container } = render(<BarChartCard title="Testlar" layout="horizontal-bars" max={100} unit="%" data={[{ name: 'Uzun nomli test', value: 40 }]} />);
    expect(container.querySelector('.chart-card__plot')).toBeInTheDocument();
  });
});

describe('ChartCard', () => {
  it('summary berilmasa sarlavha aria-label bo‘ladi', () => {
    render(
      <ChartCard title="Sarlavha">
        <div>grafik</div>
      </ChartCard>,
    );
    expect(screen.getByRole('img', { name: 'Sarlavha' })).toBeInTheDocument();
  });
});

describe('charts a11y (axe)', () => {
  it('grafik va jadval ko‘rinishida violation yo‘q', async () => {
    const { container } = render(
      <main>
        <h1>Sahifa</h1>
        <DonutChart title="Rollar taqsimoti" data={ROLES} />
        <BarChartCard title="Ball taqsimoti" data={[{ name: '0-20%', value: 1 }]} />
      </main>,
    );
    let violations = await axeViolations(container);
    expect(violations, formatViolations(violations)).toEqual([]);
    for (const btn of screen.getAllByRole('button', { name: /jadval/i })) await userEvent.click(btn);
    violations = await axeViolations(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});

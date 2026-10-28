import { lazy } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PageSkeleton, { ExamSkeleton } from './PageSkeleton';
import AppLayout from '../layout/AppLayout';
import { AuthContext } from '../../context/auth-context';
import { ThemeProvider } from '../../context/ThemeContext';
import { loaders, ROUTE_PATTERNS } from '../../utils/routeLoaders';
import { SKELETON_PAGES, skeletonVariantFor } from '../../utils/routeSkeleton';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

describe('PageSkeleton', () => {
  it.each(['dashboard', 'table', 'cards', 'form', 'detail'])('%s varianti: role=status + sr-only matn, dekorativ tana', (variant) => {
    const { container } = render(<PageSkeleton variant={variant} />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status).toHaveAttribute('data-variant', variant);
    expect(status).toHaveTextContent('Sahifa yuklanmoqda…');
    expect(status.querySelector('.sr-only')).toBeInTheDocument();
    expect(container.querySelector('.pskel__body')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('.skeleton').length).toBeGreaterThan(3);
  });
  it("noma'lum variant dashboard'ga tushadi; header o'chirilishi mumkin", () => {
    const { container } = render(<PageSkeleton variant="nope" header={false} label="Boshqa" />);
    expect(screen.getByRole('status')).toHaveTextContent('Boshqa');
    expect(container.querySelector('.pskel__header')).toBeNull();
    expect(container.querySelector('.pskel__kpis')).toBeInTheDocument();
  });
  it('ExamSkeleton: yengil, role=status, imtihon matni', () => {
    render(<ExamSkeleton />);
    expect(screen.getByRole('status')).toHaveTextContent('Test yuklanmoqda…');
    expect(screen.getByRole('status')).toHaveAttribute('data-variant', 'exam');
    expect(screen.getByRole('main')).toBeInTheDocument(); // yuklanish paytida ham landmark + h1 (axe: landmark-one-main, page-has-heading-one)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });
  it('axe', async () => {
    const { container } = render(<PageSkeleton variant="table" />);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('skeletonVariantFor', () => {
  it('har bir sahifa (loader) uchun variant belgilangan', () => {
    expect([...SKELETON_PAGES].sort()).toEqual(Object.keys(loaders).sort());
  });
  it.each([
    ['/admin', 'dashboard'],
    ['/teacher', 'dashboard'],
    ['/student', 'dashboard'],
    ['/admin/users', 'table'],
    ['/teacher/results', 'table'],
    ['/teacher/subjects', 'table'],
    ['/notifications', 'table'],
    ['/student/tests', 'cards'],
    ['/teacher/tests/new', 'form'],
    ['/profile', 'form'],
    ['/teacher/tests/3', 'detail'],
    ['/student/results/4', 'detail'],
    ['/student/take/4', 'exam'],
    ['/unknown', 'dashboard'],
  ])('%s -> %s', (p, v) => {
    expect(skeletonVariantFor(p)).toBe(v);
  });
  it('barcha shablonlar variantga ega', () => {
    for (const [, name] of ROUTE_PATTERNS) expect(SKELETON_PAGES).toContain(name);
  });
});

describe('AppLayout Suspense fallback', () => {
  it("lazy sahifa yuklanguncha Navbar/Sidebar ko'rinadi va kontent o'rnida marshrutga mos skeleton turadi", async () => {
    const Never = lazy(() => new Promise(() => {}));
    const auth = { user: makeUser('admin', { username: 'adm' }), loading: false, logout: vi.fn(), setUser: vi.fn(), refreshUser: vi.fn() };
    render(
      <MemoryRouter initialEntries={['/admin/users']}>
        <ThemeProvider>
          <AuthContext.Provider value={auth}>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="admin/users" element={<Never />} />
              </Route>
            </Routes>
          </AuthContext.Provider>
        </ThemeProvider>
      </MemoryRouter>,
    );
    const main = screen.getByRole('main');
    const skeleton = main.querySelector('.pskel');
    expect(skeleton).toBeInTheDocument();
    expect(skeleton).toHaveAttribute('data-variant', 'table');
    expect(main.querySelector('.loader')).toBeNull(); // eski spinner emas
    expect(document.querySelector('header.navbar')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: /asosiy menyu/i })).toBeInTheDocument();
  });
});

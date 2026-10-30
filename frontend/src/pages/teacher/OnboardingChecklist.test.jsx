import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OnboardingChecklist from './OnboardingChecklist';
import { onboardingSteps } from '../../utils/onboarding';
import { renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

const teacher = makeUser('teacher', { id: 7 });
const CLASSES = { count: 1, results: [{ id: 1, name: '9-A', students_count: 3 }] };
const TESTS = (extra = {}) => ({ total: 1, draft: 1, active: 0, completed: 0, ...extra });
const renderCard = (props) => renderPage(<OnboardingChecklist userId={7} {...props} />, { user: teacher });

beforeEach(() => localStorage.clear());

describe('onboardingSteps', () => {
  it('holat mavjud ma‘lumotlardan hisoblanadi', () => {
    const none = onboardingSteps({ classes: { count: 0, results: [] }, tests: { total: 0 } });
    expect(none.map((s) => s.done)).toEqual([false, false, false, false]);
    const some = onboardingSteps({ classes: { count: 1, results: [{ students_count: 0 }] }, tests: TESTS() });
    expect(some.map((s) => s.done)).toEqual([true, false, true, false]);
    const all = onboardingSteps({ classes: CLASSES, tests: TESTS({ active: 1 }) });
    expect(all.every((s) => s.done)).toBe(true);
  });

  it('hamma sinflar (can_edit=false ham) hisobga olinadi: o‘qituvchi sinf yaratmaydi', () => {
    const readOnly = { count: 2, results: [{ students_count: 5, can_edit: false }, { students_count: 0, auto_grade: 7, can_edit: false }] };
    const steps = onboardingSteps({ classes: readOnly, tests: TESTS() });
    expect(steps.map((s) => s.done)).toEqual([true, true, true, false]);
    expect(steps[0].title).not.toMatch(/yarating/i);
  });
});

describe('OnboardingChecklist', () => {
  it('fresh: to‘liq karta, 4 qadam, havolalar, progressbar 0/4', () => {
    renderCard({ classes: { count: 0, results: [] }, tests: { total: 0, active: 0, completed: 0 }, fresh: true });
    expect(screen.getByRole('heading', { name: /birinchi testingizni yarating/i })).toBeInTheDocument();
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '4');
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'Birinchi testni yaratish' })).toHaveAttribute('href', '/teacher/tests/new');
    expect(screen.queryByRole('button', { name: /yopish/i })).toBeNull();
  });

  it('qisman bajarilgan: holat MATN bilan (Bajarildi/Kutilmoqda), bajarilganda havola yo‘q', () => {
    renderCard({ classes: CLASSES, tests: TESTS() });
    const items = screen.getAllByRole('listitem');
    expect(within(items[0]).getByText('Bajarildi')).toBeInTheDocument();
    expect(within(items[0]).queryByRole('link')).toBeNull();
    expect(within(items[3]).getByText('Kutilmoqda')).toBeInTheDocument();
    expect(within(items[3]).getByRole('link')).toHaveAttribute('href', '/teacher/tests?status=draft');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '4 qadamdan 3 tasi bajarildi');
    expect(screen.getByText('3 / 4 qadam bajarildi')).toBeInTheDocument();
  });

  it('hammasi bajarilsa karta chizilmaydi', () => {
    const { container } = renderCard({ classes: CLASSES, tests: TESTS({ active: 1 }) });
    expect(container).toBeEmptyDOMElement();
  });

  it('"Yopish" localStorage ga yoziladi va keyingi ochilishda ko‘rinmaydi', async () => {
    const user = userEvent.setup();
    const first = renderCard({ classes: CLASSES, tests: TESTS() });
    await user.click(screen.getByRole('button', { name: /yopish/i }));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(localStorage.getItem('bm:onboarding-dismissed:7')).toBe('1');
    first.unmount();
    const second = renderCard({ classes: CLASSES, tests: TESTS() });
    expect(second.container).toBeEmptyDOMElement();
  });

  it('storage xato bersa ham ishlaydi (yopiladi, xato yo‘q)', async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('x');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('x');
    });
    renderCard({ classes: CLASSES, tests: TESTS() });
    await user.click(screen.getByRole('button', { name: /yopish/i }));
    expect(screen.queryByRole('progressbar')).toBeNull();
    vi.restoreAllMocks();
  });

  it('axe', async () => {
    const { container } = renderCard({ classes: CLASSES, tests: TESTS() });
    expect(formatViolations(await axeViolations(container))).toBe('');
  });
});

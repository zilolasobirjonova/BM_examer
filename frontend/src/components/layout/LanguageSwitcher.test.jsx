import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LanguageSwitcher from './LanguageSwitcher';
import Navbar from './Navbar';
import Login from '../../pages/auth/Login';
import Landing from '../../pages/public/Landing';
import StudentTests from '../../pages/student/StudentTests';
import * as studentApi from '../../api/studentTests';
import * as subjectsApi from '../../api/subjects';
import { getLanguage, setLanguage } from '../../i18n';
import { makeUser } from '../../test/renderApp';
import { page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/studentTests', () => ({ listStudentTests: vi.fn(), getTestByCode: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn() }));

const student = makeUser('student', { id: 3, username: 'stu', first_name: 'Ali', last_name: 'Karimov', grade_level: 7 });

beforeEach(() => {
  localStorage.clear();
  studentApi.listStudentTests.mockResolvedValue(page([]));
  subjectsApi.listSubjects.mockResolvedValue(page([]));
});
afterEach(async () => {
  await setLanguage('uz', { persist: false });
});

async function pick(user, name) {
  await user.click(screen.getByRole('button', { name: /^(Til|Язык|Language): / }));
  await user.click(screen.getByRole('radio', { name }));
}

describe('LanguageSwitcher (menu): a11y', () => {
  it('disclosure: aria-expanded/aria-controls, ichida radiogroup, har tilning O‘Z nomi, joriy til belgilangan', async () => {
    const user = userEvent.setup();
    renderPage(<LanguageSwitcher />);
    const trigger = screen.getByRole('button', { name: "Til: O'zbekcha" });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveTextContent('UZ');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const group = screen.getByRole('radiogroup', { name: 'Til' });
    expect(document.getElementById(trigger.getAttribute('aria-controls'))).toContainElement(group);
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.value)).toEqual(['uz', 'ru', 'en']);
    expect(within(group).getByRole('radio', { name: "O'zbekcha" })).toBeChecked();
    expect(within(group).getByRole('radio', { name: 'Русский' })).not.toBeChecked();
    expect(within(group).getByRole('radio', { name: 'English' })).not.toBeChecked();
  });

  it("aria-label tilga mos: ru 'Язык: Русский', en 'Language: English'", async () => {
    const user = userEvent.setup();
    renderPage(<LanguageSwitcher />);
    await pick(user, 'Русский');
    expect(await screen.findByRole('button', { name: 'Язык: Русский' })).toBeInTheDocument();
    await pick(user, 'English');
    expect(await screen.findByRole('button', { name: 'Language: English' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Language: English' }));
    expect(screen.getByRole('radiogroup', { name: 'Language' })).toBeInTheDocument();
  });

  it('klaviatura: strelka bilan tanlanadi, Esc yopadi va fokus triggerga qaytadi; tanlov saqlanadi (bm_lang)', async () => {
    const user = userEvent.setup();
    renderPage(<LanguageSwitcher />);
    const trigger = screen.getByRole('button', { name: /^Til:/ });
    await user.click(trigger);
    screen.getByRole('radio', { name: "O'zbekcha" }).focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(getLanguage()).toBe('ru'));
    expect(localStorage.getItem('bm_lang')).toBe('ru');
    // tanlangach panel yopiladi va fokus triggerga qaytadi
    expect(screen.queryByRole('radiogroup')).toBeNull();
    const back = screen.getByRole('button', { name: /^Язык:/ });
    expect(back).toHaveFocus();
    await user.click(back);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(back).toHaveFocus();
  });

  it('axe: yopiq va ochiq holatda 0 buzilish', async () => {
    const user = userEvent.setup();
    const { container } = renderPage(<LanguageSwitcher />);
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getByRole('button', { name: /^Til:/ }));
    v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('LanguageSwitcher (radios): Profil varianti', () => {
  it('to‘g‘ridan-to‘g‘ri radiogroup; almashtirish ishlaydi; axe 0', async () => {
    const user = userEvent.setup();
    const { container } = renderPage(<LanguageSwitcher variant="radios" />);
    const group = screen.getByRole('radiogroup', { name: 'Til' });
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
    await user.click(within(group).getByRole('radio', { name: 'English' }));
    expect(getLanguage()).toBe('en');
    expect(screen.getByRole('radiogroup', { name: 'Language' })).toBeInTheDocument();
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('til almashtirilganda sahifa matni o‘zgaradi (qayta yuklanmasdan)', () => {
  it('Login', async () => {
    const user = userEvent.setup();
    renderPage(<Login />, { user: null }); // AuthLayout o'zining LanguageSwitcher'ini o'z ichiga oladi
    expect(screen.getByRole('heading', { name: 'Tizimga kirish' })).toBeInTheDocument();
    await pick(user, 'Русский');
    expect(await screen.findByRole('heading', { name: 'Вход в систему' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Логин/)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('ru');
    await pick(user, 'English');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByText("Hisobingizga kiring")).toBeNull();
  });

  it('Landing', async () => {
    const user = userEvent.setup();
    renderPage(
      <>
        <LanguageSwitcher />
        <Landing />
      </>,
      { user: null },
    );
    expect(screen.getByText('Nimalar bor')).toBeInTheDocument();
    await pick(user, 'Русский');
    expect(await screen.findByText('Что здесь есть')).toBeInTheDocument();
    expect(screen.queryByText('Nimalar bor')).toBeNull();
    await pick(user, 'English');
    expect(await screen.findByText("What's inside")).toBeInTheDocument();
  });

  it('StudentTests', async () => {
    const user = userEvent.setup();
    renderPage(
      <>
        <LanguageSwitcher />
        <StudentTests />
      </>,
      { user: student },
    );
    expect(await screen.findByRole('heading', { name: 'Testlar', level: 1 })).toBeInTheDocument();
    expect(screen.getByLabelText("Fan bo'yicha")).toBeInTheDocument();
    await pick(user, 'Русский');
    expect(await screen.findByRole('heading', { name: 'Тесты', level: 1 })).toBeInTheDocument();
    expect(screen.getByLabelText('По предмету')).toBeInTheDocument();
    await pick(user, 'English');
    expect(await screen.findByRole('heading', { name: 'Tests', level: 1 })).toBeInTheDocument();
    expect(screen.getByLabelText('By subject')).toBeInTheDocument();
  });

  it('Navbar (foydalanuvchi menyusi, mavzu tugmasi, til tugmasi)', async () => {
    const user = userEvent.setup();
    renderPage(<Navbar onMenuClick={() => {}} />, { user: student });
    expect(screen.getByRole('button', { name: /Foydalanuvchi menyusi: Ali Karimov/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /rejimga o'tish$/ })).toBeInTheDocument();
    await pick(user, 'Русский');
    expect(await screen.findByRole('button', { name: /Меню пользователя: Ali Karimov/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Переключить на светлую тему/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Открыть меню' })).toBeInTheDocument();
    await pick(user, 'English');
    expect(await screen.findByRole('button', { name: /User menu: Ali Karimov/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Switch to light mode/ })).toBeInTheDocument();
  });
});

describe('LanguageSwitcher: bayroqlar', () => {
  it("tugmada joriy til bayrog'i (dekorativ svg) + kod; panelda har tilda bayroq, matn nomi va aria-hidden", async () => {
    const user = userEvent.setup();
    const { container } = renderPage(<LanguageSwitcher />);
    const trigger = screen.getByRole('button', { name: "Til: O'zbekcha" });
    const flag = trigger.querySelector('svg.flag');
    expect(flag).toHaveAttribute('aria-hidden', 'true');
    expect(trigger).toHaveTextContent('UZ');
    await user.click(trigger);
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    for (const r of radios) {
      const body = r.nextElementSibling;
      expect(body.querySelector('svg.flag')).toHaveAttribute('aria-hidden', 'true');
      expect(body.textContent.trim().length).toBeGreaterThan(2); // til nomi matn sifatida qoladi
    }
    const violations = await axeViolations(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});

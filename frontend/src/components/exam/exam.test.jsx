import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import CodeInput from './CodeInput';
import CodeEntryForm from './CodeEntryForm';
import ConnectionBanner from './ConnectionBanner';
import SaveStatus from './SaveStatus';
import ChoiceGroup from './ChoiceGroup';
import ExamTimer from './ExamTimer';
import * as studentApi from '../../api/studentTests';
import { apiError, deferred, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { useState } from 'react';

vi.mock('../../api/studentTests', () => ({ getTestByCode: vi.fn() }));

function Controlled(props) {
  const [v, setV] = useState('');
  return <CodeInput value={v} onChange={setV} {...props} />;
}

const renderForm = () =>
  renderPage(
    <Routes>
      <Route path="/" element={<CodeEntryForm />} />
      <Route path="/student/tests/:id" element={<div>TAFSILOT SAHIFASI</div>} />
    </Routes>,
    { route: '/' },
  );

beforeEach(() => vi.clearAllMocks());

describe('CodeInput', () => {
  it('avtomatik katta harf, probel/chiziqcha tozalanadi, 6 belgigacha; "BM-" prefiksi ko‘rinib turadi', async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const input = screen.getByLabelText('Test kodi');
    await user.type(input, 'a1 b-2c3dd');
    expect(input).toHaveValue('A1B2C3');
    expect(screen.getByText('BM-')).toBeInTheDocument();
  });

  it('to‘liq kod joylashtirilsa (bm-a1b2c3) prefiks olib tashlanadi', async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const input = screen.getByLabelText('Test kodi');
    await user.click(input);
    await user.paste('bm-a1b2c3');
    expect(input).toHaveValue('A1B2C3');
  });

  it('xato matni role=alert va aria-invalid/aria-describedby bilan bog‘lanadi', () => {
    render(<CodeInput value="A1" onChange={() => {}} error="Kod noto'g'ri" />);
    const input = screen.getByLabelText('Test kodi');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent("Kod noto'g'ri");
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
  });

  it('axe', async () => {
    const { container } = render(<Controlled />);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('CodeEntryForm', () => {
  it('bo‘sh yuborilsa xato, so‘rov ketmaydi; fokus maydonga', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Testga kirish' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Test kodini kiriting');
    expect(studentApi.getTestByCode).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Test kodi')).toHaveFocus();
  });

  it('qisqa kod -> format xabari', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText('Test kodi'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Testga kirish' }));
    expect(screen.getByRole('alert')).toHaveTextContent('6 ta belgi');
    expect(studentApi.getTestByCode).not.toHaveBeenCalled();
  });

  it('Enter bilan yuboriladi, kichik harf "BM-A1B2C3" ko‘rinishiga keltiriladi, tafsilotga o‘tadi', async () => {
    studentApi.getTestByCode.mockResolvedValue({ id: 9 });
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText('Test kodi'), 'a1b2c3{Enter}');
    expect(studentApi.getTestByCode).toHaveBeenCalledWith('BM-A1B2C3', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(await screen.findByText('TAFSILOT SAHIFASI')).toBeInTheDocument();
  });

  it('404 -> "Bunday kodli faol test topilmadi"', async () => {
    studentApi.getTestByCode.mockRejectedValue(apiError(404, { detail: 'Not found.' }));
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText('Test kodi'), 'zzzzzz{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Bunday kodli faol test topilmadi');
    expect(screen.getByLabelText('Test kodi')).toHaveAttribute('aria-invalid', 'true');
  });

  it('throttle (429) va tarmoq xatolari o‘zbekcha xabar bilan', async () => {
    studentApi.getTestByCode.mockRejectedValueOnce(apiError(429, {}, { 'retry-after': '12' })).mockRejectedValueOnce({ isAxiosError: true });
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText('Test kodi'), 'a1b2c3{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('12 soniyadan keyin');
    await user.click(screen.getByRole('button', { name: 'Testga kirish' }));
    expect(await screen.findByText(/Serverga ulanib bo'lmadi/)).toBeInTheDocument();
  });

  it('yuborilayotganda qayta yuborib bo‘lmaydi (double-submit)', async () => {
    const d = deferred();
    studentApi.getTestByCode.mockReturnValue(d.promise);
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText('Test kodi'), 'a1b2c3');
    await user.dblClick(screen.getByRole('button', { name: 'Testga kirish' }));
    expect(studentApi.getTestByCode).toHaveBeenCalledTimes(1);
    await act(async () => {
      d.resolve({ id: 1 });
    });
  });

  it('yozishni boshlasa xato yo‘qoladi', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Testga kirish' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Test kodi'), 'a');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('axe (xato holati bilan)', async () => {
    const user = userEvent.setup();
    const { container } = renderForm();
    await user.click(screen.getByRole('button', { name: 'Testga kirish' }));
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('ConnectionBanner / SaveStatus', () => {
  it('muammo yo‘q bo‘lsa hech narsa chiqmaydi; muammoda role=alert va qayta urinish', async () => {
    const onRetry = vi.fn();
    const { container, rerender } = render(<ConnectionBanner onRetry={onRetry} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ConnectionBanner problem unsaved={2} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Ulanish muammosi — javoblaringiz hali serverga saqlanmadi (2 ta savol)');
    await userEvent.click(screen.getByRole('button', { name: 'Hozir urinish' }));
    expect(onRetry).toHaveBeenCalled();
    rerender(<ConnectionBanner offline />);
    expect(screen.getByRole('alert')).toHaveTextContent('Internet aloqasi yo‘q');
  });

  it('SaveStatus: har holatda ikonka + matn, element DOIM DOM’da (polite)', () => {
    const { rerender } = render(<SaveStatus />);
    const el = screen.getByRole('status');
    expect(el).toHaveAttribute('aria-live', 'polite');
    expect(el).toBeEmptyDOMElement();
    rerender(<SaveStatus status="saving" />);
    expect(el).toHaveTextContent('Saqlanmoqda…');
    rerender(<SaveStatus status="saved" />);
    expect(el).toHaveTextContent('Saqlandi');
    rerender(<SaveStatus status="error" error="Saqlanmadi — qayta uriladi" />);
    expect(el).toHaveTextContent('Saqlanmadi');
    expect(el.querySelector('svg')).not.toBeNull();
  });
});

describe('ChoiceGroup', () => {
  const choices = [{ id: 1, text: 'A' }, { id: 2, text: 'B' }];
  it('fieldset+legend, radio; qayta tartiblamaydi; disabled', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<ChoiceGroup choices={[...choices].reverse()} selected={[]} onChange={onChange} legend="Tanlang" />);
    expect(screen.getByRole('group', { name: 'Tanlang' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map((r) => r.closest('label').textContent)).toEqual(['B', 'A']);
    await userEvent.click(screen.getByRole('radio', { name: 'A' }));
    expect(onChange).toHaveBeenCalledWith([1]);
    rerender(<ChoiceGroup choices={choices} selected={[1]} onChange={onChange} legend="Tanlang" disabled />);
    expect(screen.getByRole('radio', { name: 'A' })).toBeDisabled();
  });

  it('checkbox: tanlash va bekor qilish', async () => {
    const onChange = vi.fn();
    render(<ChoiceGroup choices={choices} selected={[1]} multiple onChange={onChange} legend="Tanlang" />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'B' }));
    expect(onChange).toHaveBeenLastCalledWith([1, 2]);
    await userEvent.click(screen.getByRole('checkbox', { name: 'A' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('formulali variantga aniq nom beriladi (KaTeX MathML nom bermasligi mumkin)', () => {
    render(<ChoiceGroup choices={[{ id: 1, text: '$1/2$' }, { id: 2, text: 'Oddiy' }]} selected={[]} onChange={() => {}} legend="Tanlang" />);
    expect(screen.getByRole('radio', { name: '1/2' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Oddiy' })).not.toHaveAttribute('aria-label');
  });

  it('axe', async () => {
    const { container } = render(<ChoiceGroup choices={choices} selected={[2]} onChange={() => {}} legend="Tanlang" />);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('ExamTimer', () => {
  it('server offseti hisobga olinadi (mijoz soati 60 s orqada)', () => {
    const serverNow = Date.now() + 60000;
    render(<ExamTimer expiresAt={serverNow + 600000} serverOffsetMs={60000} />);
    expect(screen.getByRole('timer', { name: 'Qolgan vaqt' })).toHaveTextContent(/^(10:00|09:59)$/);
  });

  it('1 soatdan ortiq: H:MM:SS; onExpire BIR marta', () => {
    vi.useFakeTimers();
    try {
      const onExpire = vi.fn();
      render(<ExamTimer expiresAt={Date.now() + 3725000} onExpire={onExpire} />);
      expect(screen.getByRole('timer', { name: 'Qolgan vaqt' })).toHaveTextContent('1:02:05');
      act(() => {
        vi.advanceTimersByTime(3725000 + 2000);
      });
      expect(onExpire).toHaveBeenCalledTimes(1);
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(onExpire).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('timer', { name: 'Qolgan vaqt' })).toHaveTextContent('00:00');
    } finally {
      vi.useRealTimers();
    }
  });

  it('har soniyada emas, faqat chegaralarda e‘lon: 10/5/1 daqiqa va 30 soniya', () => {
    vi.useFakeTimers();
    try {
      render(<ExamTimer expiresAt={Date.now() + 700000} />);
      const live = () => document.querySelector('.exam-timer [role=status]').textContent;
      expect(live()).toBe('');
      const seen = [];
      for (let i = 0; i < 700; i += 1) {
        act(() => {
          vi.advanceTimersByTime(1000);
        });
        const t = live();
        if (seen[seen.length - 1] !== t) seen.push(t);
      }
      expect(seen).toEqual(['', '10 daqiqadan kam qoldi', '5 daqiqadan kam qoldi', '1 daqiqadan kam qoldi', '30 soniya qoldi', 'Vaqt tugadi']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ogohlantirish darajalari matn+ikonka bilan (rangga tayanmaydi)', () => {
    const { rerender } = render(<ExamTimer expiresAt={Date.now() + 400000} />);
    expect(document.querySelector('.exam-timer--ok')).not.toBeNull();
    rerender(<ExamTimer expiresAt={Date.now() + 200000} />);
    expect(document.querySelector('.exam-timer--warning .exam-timer__hint')).toHaveTextContent('5 daqiqadan kam qoldi');
    rerender(<ExamTimer expiresAt={Date.now() + 30000} />);
    expect(document.querySelector('.exam-timer--danger .exam-timer__hint svg')).not.toBeNull();
  });

  it('axe', async () => {
    const { container } = render(<ExamTimer expiresAt={Date.now() + 200000} />);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

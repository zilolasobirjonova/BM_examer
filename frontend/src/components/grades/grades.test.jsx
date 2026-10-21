import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import GradePicker from './GradePicker';
import GradeNotice from './GradeNotice';
import { StudentGradeBadge, TestGradesBadge } from './GradeBadge';
import SubmitReasonBadge from '../results/SubmitReasonBadge';
import { AuthContext } from '../../context/auth-context';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

function Harness({ initial = [], disabled = false, error }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <GradePicker value={value} onChange={setValue} disabled={disabled} error={error} hint="Tanlanmasa, daraja bo'yicha cheklanmaydi." />
      <output data-testid="value">{JSON.stringify(value)}</output>
    </>
  );
}

describe('GradePicker', () => {
  it('group + 11 ta checkbox (aria-nomi "N-sinf"), xulosa va izoh', () => {
    render(<Harness />);
    const group = screen.getByRole('group', { name: 'Sinf darajalari' });
    expect(group).toHaveAccessibleDescription(/Tanlanmagan/);
    expect(screen.getAllByRole('checkbox')).toHaveLength(11);
    expect(screen.getByRole('checkbox', { name: '5-sinf' })).not.toBeChecked();
    expect(screen.getByText("Tanlanmasa, daraja bo'yicha cheklanmaydi.")).toBeInTheDocument();
  });

  it('klaviatura (Space) va sichqoncha bilan tanlash; saralangan natija; xulosa matni', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('checkbox', { name: '7-sinf' }));
    await user.click(screen.getByRole('checkbox', { name: '5-sinf' }));
    screen.getByRole('checkbox', { name: '6-sinf' }).focus();
    await user.keyboard(' ');
    expect(screen.getByTestId('value')).toHaveTextContent('[5,6,7]');
    expect(screen.getByText('Tanlangan: 5–7-sinflar.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: '6-sinf' }));
    expect(screen.getByTestId('value')).toHaveTextContent('[5,7]');
  });

  it('"Hammasi" va "Tozalash"', async () => {
    const user = userEvent.setup();
    render(<Harness initial={[3]} />);
    await user.click(screen.getByRole('button', { name: 'Hammasi' }));
    expect(screen.getByTestId('value')).toHaveTextContent('[1,2,3,4,5,6,7,8,9,10,11]');
    expect(screen.getByRole('button', { name: 'Hammasi' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Tozalash' }));
    expect(screen.getByTestId('value')).toHaveTextContent('[]');
    expect(screen.getByRole('button', { name: 'Tozalash' })).toBeDisabled();
  });

  it('disabled: checkboxlar o‘chiq, tugmalar yo‘q (faqat o‘qish)', () => {
    render(<Harness initial={[4, 5]} disabled />);
    expect(screen.getByRole('checkbox', { name: '4-sinf' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: '4-sinf' })).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Hammasi' })).toBeNull();
  });

  it('xato matni alert + aria-describedby; axe 0 violation', async () => {
    const { container } = render(<Harness initial={[2]} error="Daraja noto'g'ri." />);
    expect(screen.getByRole('alert')).toHaveTextContent("Daraja noto'g'ri.");
    expect(screen.getByRole('group', { name: 'Sinf darajalari' })).toHaveAccessibleDescription(/Daraja noto'g'ri/);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('belgilar', () => {
  it('TestGradesBadge: oraliq; bo‘sh -> yo‘q (yoki showAll)', () => {
    const { container, rerender } = render(<TestGradesBadge levels={[5, 6, 7]} />);
    expect(container).toHaveTextContent('5–7-sinflar');
    rerender(<TestGradesBadge levels={[]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<TestGradesBadge levels={[]} showAll />);
    expect(container).toHaveTextContent('Barcha sinflar');
  });
  it('StudentGradeBadge', () => {
    const { container, rerender } = render(<StudentGradeBadge level={9} />);
    expect(container).toHaveTextContent('9-sinf');
    rerender(<StudentGradeBadge level={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<StudentGradeBadge level={null} fallback="—" />);
    expect(container).toHaveTextContent('—');
  });
});

describe('SubmitReasonBadge', () => {
  it.each([
    ['manual', "Qo'lda"],
    ['timeout', 'Vaqt tugadi'],
    ['leave_limit', 'Oynadan chiqdi (avto)'],
    ['test_closed', 'Test yakunlandi'],
    ['unknown_future', 'Test yakunlandi'],
  ])('%s -> %s', (reason, text) => {
    const { container } = render(<SubmitReasonBadge reason={reason} />);
    expect(container).toHaveTextContent(text);
  });
  it('"" va yo‘q -> hech narsa; oynadan chiqish ogohlantiruvchi (ikonka + matn)', () => {
    const { container, rerender } = render(<SubmitReasonBadge reason="" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<SubmitReasonBadge />);
    expect(container).toBeEmptyDOMElement();
    rerender(<SubmitReasonBadge reason="leave_limit" />);
    expect(container.querySelector('.ui-badge--warning svg')).not.toBeNull();
    rerender(<SubmitReasonBadge reason="timeout" prefix />);
    expect(container).toHaveTextContent('Yakunlanish: Vaqt tugadi');
  });
});

describe('GradeNotice', () => {
  const renderNotice = (user) =>
    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ user }}>
          <GradeNotice />
        </AuthContext.Provider>
      </MemoryRouter>,
    );
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('darajasi yo‘q o‘quvchi: banner + Profilga havola; yopilsa eslab qolinadi', async () => {
    const user = userEvent.setup();
    const { unmount } = renderNotice(makeUser('student', { id: 4, grade_level: null }));
    expect(screen.getByText(/Sinf darajangizni tanlang/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Profilga o'tish" })).toHaveAttribute('href', '/profile');
    await user.click(screen.getByRole('button', { name: 'Eslatmani yopish' }));
    expect(screen.queryByText(/Sinf darajangizni tanlang/)).toBeNull();
    unmount();
    renderNotice(makeUser('student', { id: 4, grade_level: null }));
    expect(screen.queryByText(/Sinf darajangizni tanlang/)).toBeNull();
    // boshqa foydalanuvchida yana ko'rinadi
    renderNotice(makeUser('student', { id: 5, grade_level: null }));
    expect(screen.getByText(/Sinf darajangizni tanlang/)).toBeInTheDocument();
  });

  it('daraja bor yoki o‘quvchi emas -> ko‘rinmaydi', () => {
    const { container, unmount } = renderNotice(makeUser('student', { id: 4, grade_level: 6 }));
    expect(container).toBeEmptyDOMElement();
    unmount();
    const r = renderNotice(makeUser('teacher', { id: 9, grade_level: null }));
    expect(r.container).toBeEmptyDOMElement();
  });

  it('localStorage xato bersa (private rejim): banner baribir ishlaydi va yopiladi, xato tashlamaydi', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const user = userEvent.setup();
    renderNotice(makeUser('student', { id: 4, grade_level: null }));
    expect(screen.getByText(/Sinf darajangizni tanlang/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Eslatmani yopish' }));
    expect(screen.queryByText(/Sinf darajangizni tanlang/)).toBeNull();
  });

  it('axe', async () => {
    const { container } = renderNotice(makeUser('student', { id: 4, grade_level: null }));
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

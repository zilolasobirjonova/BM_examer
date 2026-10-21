import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Toaster } from 'react-hot-toast';
import * as classesApi from '../../api/classes';
import AccessBadge from './AccessBadge';
import AccessPicker from './AccessPicker';
import AddStudentsModal from './AddStudentsModal';
import ClassFormModal from './ClassFormModal';
import ClassPicker from './ClassPicker';
import ClassTestBadge from './ClassTestBadge';
import MyClasses from './MyClasses';
import ResultSummaryPanel from './ResultSummaryPanel';
import KindIcon from '../notifications/KindIcon';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/classes', () => ({
  listClasses: vi.fn(),
  createClass: vi.fn(),
  updateClass: vi.fn(),
  addStudents: vi.fn(),
}));

const C = (id, name, extra = {}) => ({ id, name, students_count: 5, ...extra });
const CLASSES = [C(1, '9-A'), C(2, '9-B')];

beforeEach(() => {
  vi.clearAllMocks();
  classesApi.listClasses.mockImplementation(() => Promise.resolve(page(CLASSES)));
});

describe('ClassPicker', () => {
  function Harness({ initial = [], ...rest }) {
    const [value, setValue] = useState(initial);
    return <ClassPicker classes={CLASSES} value={value} onChange={setValue} {...rest} />;
  }

  it('fieldset/legend, kataklar, tanlangan soni aria-live, tanlash va bekor qilish', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const group = screen.getByRole('group', { name: 'Sinflar' });
    expect(within(group).getByText('Tanlangan: 0 ta')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: '9-B' }));
    expect(screen.getByRole('checkbox', { name: '9-B' })).toBeChecked();
    expect(screen.getByText('Tanlangan: 1 ta')).toHaveAttribute('aria-live', 'polite');
    await user.click(screen.getByRole('checkbox', { name: '9-B' }));
    expect(screen.getByText('Tanlangan: 0 ta')).toBeInTheDocument();
  });

  it('onChange tartibi ro‘yxat tartibi bilan (barqaror)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ClassPicker classes={CLASSES} value={['2']} onChange={onChange} />);
    await user.click(screen.getByRole('checkbox', { name: '9-A' }));
    expect(onChange).toHaveBeenCalledWith(['1', '2']);
  });

  it('4 tadan ko‘p sinfda "Hammasini belgilash" / "Tozalash"', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 5 }, (_, i) => C(i + 1, `S${i + 1}`));
    const onChange = vi.fn();
    render(<ClassPicker classes={many} value={[]} onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Hammasini belgilash' }));
    expect(onChange).toHaveBeenCalledWith(['1', '2', '3', '4', '5']);
    await user.click(screen.getByRole('button', { name: 'Tozalash' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('xato matni role=alert va fieldset ga bog‘langan; disabled', () => {
    render(<ClassPicker classes={CLASSES} value={[]} onChange={() => {}} error="Kamida bitta sinfni tanlang." disabled />);
    expect(screen.getByRole('alert')).toHaveTextContent('Kamida bitta sinfni tanlang.');
    expect(screen.getByRole('group', { name: 'Sinflar' })).toBeDisabled();
    expect(screen.getByRole('group', { name: 'Sinflar' })).toHaveAccessibleDescription(/Kamida bitta/);
  });

  it('axe', async () => {
    const { container } = render(<Harness initial={['1']} error="Xato" />);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('AccessPicker', () => {
  function Harness({ initialAccess = 'code', initialIds = [], ...rest }) {
    const [access, setAccess] = useState(initialAccess);
    const [ids, setIds] = useState(initialIds);
    return <AccessPicker access={access} classIds={ids} onAccessChange={setAccess} onClassIdsChange={setIds} {...rest} />;
  }

  it('"code" da sinflar yuklanmaydi; "classes" tanlanganda yuklanadi va ro‘yxat chiqadi', async () => {
    const user = userEvent.setup();
    renderPage(<Harness />);
    expect(screen.getByRole('radio', { name: /Hamma — test kodi bilan/ })).toBeChecked();
    expect(classesApi.listClasses).not.toHaveBeenCalled();
    await user.click(screen.getByRole('radio', { name: /Faqat tanlangan sinflar/ }));
    expect(await screen.findByRole('checkbox', { name: '9-A' })).toBeInTheDocument();
    expect(classesApi.listClasses).toHaveBeenCalledWith({ page_size: 200, ordering: 'name' }, expect.any(Object));
  });

  it('boshlang‘ich "classes" bo‘lsa darhol yuklanadi va belgilar saqlanadi', async () => {
    renderPage(<Harness initialAccess="classes" initialIds={['2']} />);
    expect(await screen.findByRole('checkbox', { name: '9-B' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: '9-A' })).not.toBeChecked();
  });

  it('knownClasses ro‘yxatda bo‘lmasa ham ko‘rinadi', async () => {
    renderPage(<Harness initialAccess="classes" initialIds={['9']} knownClasses={[{ id: 9, name: 'Eski sinf' }]} />);
    expect(await screen.findByRole('checkbox', { name: 'Eski sinf' })).toBeChecked();
  });

  it('sinflari yo‘q o‘qituvchi: yo‘l-yo‘riq va "Birinchi sinfni yaratish" (yaratilgach tanlanadi)', async () => {
    const user = userEvent.setup();
    classesApi.listClasses.mockResolvedValue(page([]));
    classesApi.createClass.mockResolvedValue(C(7, '10-A'));
    renderPage(
      <>
        <Harness initialAccess="classes" />
        <Toaster />
      </>,
    );
    expect(await screen.findByText("Sizda hali sinflar yo'q")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Birinchi sinfni yaratish/ }));
    await user.type(screen.getByLabelText(/Sinf nomi/), '10-A');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    expect(await screen.findByRole('checkbox', { name: '10-A' })).toBeChecked();
    expect(classesApi.createClass).toHaveBeenCalledWith({ name: '10-A', description: '' });
  });

  it('yuklash xatosi: alert + qayta urinish', async () => {
    const user = userEvent.setup();
    classesApi.listClasses.mockRejectedValueOnce(apiError(500, '<html>'));
    renderPage(<Harness initialAccess="classes" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Sinflar ro'yxatini yuklab bo'lmadi/);
    await user.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByRole('checkbox', { name: '9-A' })).toBeInTheDocument();
  });

  it('yuklanish skeleton (status) va axe', async () => {
    const d = deferred();
    classesApi.listClasses.mockReturnValueOnce(d.promise);
    const { container } = renderPage(<Harness initialAccess="classes" />);
    expect(screen.getByRole('status')).toHaveTextContent('Sinflar yuklanmoqda');
    d.resolve(page(CLASSES));
    await screen.findByRole('checkbox', { name: '9-A' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('AccessBadge va ClassTestBadge', () => {
  it('kod bilan / sinflar (nomlar) / qisqartirish', () => {
    const { rerender } = render(<AccessBadge test={{ access: 'code' }} />);
    expect(screen.getByText('Kod bilan')).toBeInTheDocument();
    rerender(<AccessBadge test={{ access: 'classes', assigned_classes_info: [{ id: 1, name: '9-A' }, { id: 2, name: '9-B' }] }} />);
    expect(screen.getByText('Sinflar: 9-A, 9-B')).toBeInTheDocument();
    rerender(<AccessBadge showNames={false} test={{ access: 'classes', assigned_classes_info: [{ id: 1, name: '9-A' }] }} />);
    expect(screen.getByText('Sinflar')).toBeInTheDocument();
    rerender(<ClassTestBadge />);
    expect(screen.getByText('Sinf testi')).toBeInTheDocument();
  });
});

describe('ResultSummaryPanel', () => {
  it('statistika, nusxalash tugmali ro‘yxatlar, bo‘sh ro‘yxat chizilmaydi, status roli va fokus', () => {
    render(
      <ResultSummaryPanel
        title="Natija"
        stats={[
          { key: 'a', text: '3 ta qo‘shildi', tone: 'success' },
          { key: 'b', text: '1 ta topilmadi', tone: 'warning' },
        ]}
        lists={[
          { key: 'nf', title: 'Topilmaganlar', items: ['x1', 'x2'] },
          { key: 'empty', title: 'Bo‘sh', items: [] },
        ]}
      />,
    );
    const panel = screen.getByRole('status', { name: 'Natija' });
    expect(panel).toHaveFocus();
    expect(within(panel).getByText('3 ta qo‘shildi')).toBeInTheDocument();
    expect(screen.getByText('Topilmaganlar (2)')).toBeInTheDocument();
    expect(screen.queryByText(/Bo‘sh \(/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /2 ta nomni nusxalash/ })).toBeInTheDocument();
    expect(screen.getByText('x1')).toBeInTheDocument();
  });
});

describe('ClassFormModal', () => {
  it('yaratish: nom majburiy, payload, onSaved', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    classesApi.createClass.mockResolvedValue(C(5, '9-A'));
    render(<ClassFormModal onClose={() => {}} onSaved={onSaved} />);
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    expect(await screen.findByText('Sinf nomi majburiy.')).toBeInTheDocument();
    expect(classesApi.createClass).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/Sinf nomi/), '  9-A ');
    await user.type(screen.getByLabelText('Tavsif'), 'Matematika');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(C(5, '9-A'), false));
    expect(classesApi.createClass).toHaveBeenCalledWith({ name: '9-A', description: 'Matematika' });
  });

  it('takror nom (400 already_taken) maydon ostida', async () => {
    const user = userEvent.setup();
    classesApi.createClass.mockRejectedValue(apiError(400, { name: ['Sizda bu nomli sinf allaqachon mavjud.'] }));
    render(<ClassFormModal onClose={() => {}} onSaved={() => {}} />);
    await user.type(screen.getByLabelText(/Sinf nomi/), '9-A');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    const input = screen.getByLabelText(/Sinf nomi/);
    await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Sizda bu nomli sinf allaqachon mavjud.')).toBeInTheDocument();
  });

  it('tahrirlash: faqat o‘zgargan maydon PATCH qilinadi; o‘zgarmasa so‘rov yo‘q', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const cls = C(5, '9-A', { description: 'Eski' });
    classesApi.updateClass.mockResolvedValue({ ...cls, name: '9-B' });
    const { unmount } = render(<ClassFormModal schoolClass={cls} onClose={() => {}} onSaved={onSaved} />);
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(cls, true));
    expect(classesApi.updateClass).not.toHaveBeenCalled();
    unmount();
    render(<ClassFormModal schoolClass={cls} onClose={() => {}} onSaved={onSaved} />);
    const input = screen.getByLabelText(/Sinf nomi/);
    await user.clear(input);
    await user.type(input, '9-B');
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(classesApi.updateClass).toHaveBeenCalledWith(5, { name: '9-B' }));
  });

  it('axe (dialog)', async () => {
    render(<ClassFormModal onClose={() => {}} onSaved={() => {}} />);
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('AddStudentsModal', () => {
  const setup = (props = {}) => {
    const onChanged = vi.fn();
    const onClose = vi.fn();
    render(<AddStudentsModal classId={4} className="9-A" onChanged={onChanged} onClose={onClose} {...props} />);
    return { onChanged, onClose };
  };

  it('matnni tozalaydi (ajratgichlar, "@", takrorlar) va yig‘ma qatorni ko‘rsatadi; yuboriladigan massiv tozalangan', async () => {
    const user = userEvent.setup();
    classesApi.addStudents.mockResolvedValue({ added: 3, already_members: 0, not_found: [], not_found_ids: [], not_students: [] });
    const { onChanged } = setup();
    await user.click(screen.getByLabelText(/O'quvchilar logini/));
    await user.paste('ali, @vali\nali\n\n soli;hasan');
    expect(screen.getByText('4 ta username, 1 ta takror olib tashlandi.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "Qo'shish" }));
    await waitFor(() => expect(classesApi.addStudents).toHaveBeenCalledWith(4, { usernames: ['ali', 'vali', 'soli', 'hasan'] }));
    expect(onChanged).toHaveBeenCalled();
  });

  it('natija paneli: qo‘shildi/allaqachon a‘zo, topilmaganlar va o‘quvchi emaslar ro‘yxati', async () => {
    const user = userEvent.setup();
    classesApi.addStudents.mockResolvedValue({ added: 2, already_members: 1, not_found: ['yoq1', 'yoq2'], not_found_ids: [], not_students: ['ustoz'] });
    setup();
    await user.type(screen.getByLabelText(/O'quvchilar logini/), 'a b c yoq1 yoq2 ustoz');
    await user.click(screen.getByRole('button', { name: "Qo'shish" }));
    const panel = await screen.findByRole('status', { name: /natijasi/ });
    expect(within(panel).getByText("2 ta o'quvchi qo'shildi")).toBeInTheDocument();
    expect(within(panel).getByText("1 ta allaqachon a'zo edi")).toBeInTheDocument();
    expect(within(panel).getByText('2 ta username topilmadi')).toBeInTheDocument();
    expect(within(panel).getByText("1 ta foydalanuvchi o'quvchi emas")).toBeInTheDocument();
    expect(within(panel).getByText('yoq1')).toBeInTheDocument();
    expect(within(panel).getByText('ustoz')).toBeInTheDocument();
    expect(within(panel).getAllByRole('button', { name: /nomni nusxalash/ })).toHaveLength(2);
    // topilmaganlarni qayta urinish -> forma shu nomlar bilan
    await user.click(screen.getByRole('button', { name: 'Topilmaganlarni qayta urinish' }));
    expect(screen.getByLabelText(/O'quvchilar logini/)).toHaveValue('yoq1\nyoq2');
  });

  it('500 limiti oldindan tekshiriladi: yuborilmaydi', async () => {
    const user = userEvent.setup();
    setup();
    const big = Array.from({ length: 501 }, (_, i) => `u${i}`).join(' ');
    await user.click(screen.getByLabelText(/O'quvchilar logini/));
    await user.paste(big);
    expect(screen.getByText(/ko'pi bilan 500 ta/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Qo'shish" })).toBeDisabled();
    expect(classesApi.addStudents).not.toHaveBeenCalled();
  });

  it('bo‘sh yuborish -> xato; backend xatosi (usernames) maydonda', async () => {
    const user = userEvent.setup();
    classesApi.addStudents.mockRejectedValue(apiError(400, { usernames: ['Noto‘g‘ri ro‘yxat.'] }));
    setup();
    await user.click(screen.getByRole('button', { name: "Qo'shish" }));
    expect(await screen.findByText('Kamida bitta username kiriting.')).toBeInTheDocument();
    expect(classesApi.addStudents).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/O'quvchilar logini/), 'ali');
    await user.click(screen.getByRole('button', { name: "Qo'shish" }));
    expect(await screen.findByText('Noto‘g‘ri ro‘yxat.')).toBeInTheDocument();
  });

  it('ro‘yxatdan o‘tmagan o‘quvchi uchun yo‘l-yo‘riq matni bor; axe (forma va natija)', async () => {
    const user = userEvent.setup();
    classesApi.addStudents.mockResolvedValue({ added: 1, already_members: 0, not_found: ['x'], not_found_ids: [], not_students: [] });
    setup();
    expect(screen.getByText(/hali ro'yxatdan o'tmagan bo'lsa/)).toBeInTheDocument();
    expect(screen.queryByText(/Bosqich 9/)).toBeNull(); // eslatma haqiqiy imkoniyat bilan almashdi (Bosqich 9b)
    let v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
    await user.type(screen.getByLabelText(/O'quvchilar logini/), 'a x');
    await user.click(screen.getByRole('button', { name: "Qo'shish" }));
    await screen.findByRole('status', { name: /natijasi/ });
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('MyClasses (o‘quvchi)', () => {
  it('sinflar: nom, o‘qituvchi, o‘quvchilar soni', async () => {
    classesApi.listClasses.mockResolvedValue(page([C(1, '9-A', { owner_name: 'Ustoz Birinchi', students_count: 12 })]));
    renderPage(<MyClasses />);
    expect(await screen.findByText('9-A')).toBeInTheDocument();
    expect(screen.getByText('Ustoz Birinchi')).toBeInTheDocument();
    expect(screen.getByText("12 ta o'quvchi")).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Mening sinflarim/ })).toBeInTheDocument();
  });

  it('bo‘sh holat va xato (qayta urinish)', async () => {
    const user = userEvent.setup();
    classesApi.listClasses.mockResolvedValueOnce(page([]));
    const { unmount } = renderPage(<MyClasses />);
    expect(await screen.findByText("Siz hali sinfga qo'shilmagansiz")).toBeInTheDocument();
    unmount();
    classesApi.listClasses.mockRejectedValueOnce(apiError(500, '<html>'));
    renderPage(<MyClasses />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('9-A')).toBeInTheDocument();
  });

  it('axe', async () => {
    classesApi.listClasses.mockResolvedValue(page([C(1, '9-A', { owner_name: 'U' })]));
    const { container } = renderPage(<MyClasses />);
    await screen.findByText('9-A');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('KindIcon: yangi turlar', () => {
  it('test_assigned va class_added o‘z ikonkasi bilan (dekorativ)', () => {
    const { container, rerender } = render(<KindIcon kind="test_assigned" />);
    expect(container.querySelector('.notif-kind--info svg')).toBeTruthy();
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
    rerender(<KindIcon kind="class_added" />);
    expect(container.querySelector('.notif-kind--success svg')).toBeTruthy();
    rerender(<KindIcon kind="unknown_kind" />);
    expect(container.querySelector('.notif-kind--neutral svg')).toBeTruthy();
  });
});

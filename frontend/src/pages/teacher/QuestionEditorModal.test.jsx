import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QuestionEditorModal from './QuestionEditorModal';
import * as api from '../../api/questions';
import { apiError, deferred, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/questions', () => ({
  createQuestion: vi.fn(),
  updateQuestion: vi.fn(),
  uploadQuestionImage: vi.fn(),
  deleteQuestionImage: vi.fn(),
}));

const teacher = makeUser('teacher', { id: 7 });
const SAVED = { id: 40, question_type: 'single', text: 'S', image: null, choices: [] };
const EXISTING = {
  id: 40,
  question_type: 'multiple',
  text: 'Tub sonlar $p$',
  has_formula: true,
  difficulty: 'hard',
  points: 3,
  image: 'http://x/media/a.png',
  choices: [
    { id: 1, text: '2', is_correct: true, order: 0 },
    { id: 2, text: '4', is_correct: false, order: 1 },
    { id: 3, text: '3', is_correct: true, order: 2 },
  ],
};

let onSaved;
let onClose;
const open = (question = null) => {
  onSaved = vi.fn();
  onClose = vi.fn();
  return renderPage(<QuestionEditorModal testId={5} question={question} onClose={onClose} onSaved={onSaved} />, { user: teacher });
};
const dialog = () => screen.getByRole('dialog');
const textBox = () => screen.getByRole('textbox', { name: /^Savol matni/ });
const save = (user) => user.click(within(dialog()).getByRole('button', { name: 'Saqlash' }));
const png = (name = 'a.png', type = 'image/png', size = 100) => {
  const f = new File(['x'], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

async function fillSingle(user, { text = 'Poytaxt?', a = 'Toshkent', b = 'Buxoro', correct = 0 } = {}) {
  await user.type(textBox(), text);
  await user.type(screen.getByLabelText('A varianti'), a);
  await user.type(screen.getByLabelText('B varianti'), b);
  await user.click(screen.getAllByRole('radio', { name: /varianti to'g'ri/ })[correct]);
}

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.useRealTimers());

describe('QuestionEditorModal: turlar va variantlar', () => {
  it('boshlang‘ich: single, 4 ta bo‘sh variant (radio), fokus ichkarida', () => {
    open();
    expect(dialog()).toHaveAccessibleName("Savol qo'shish");
    expect(screen.getByRole('radio', { name: 'Bitta javob' })).toBeChecked();
    expect(screen.getAllByRole('radio', { name: /varianti to'g'ri/ })).toHaveLength(4);
    expect(dialog()).toContainElement(document.activeElement);
  });

  it('multiple: variantlar checkbox, bir nechta to‘g‘ri belgilanadi; single’ga qaytganda bittasi qoladi', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('radio', { name: "Ko'p javobli" }));
    const boxes = screen.getAllByRole('checkbox', { name: /varianti to'g'ri/ });
    expect(boxes).toHaveLength(4);
    await user.click(boxes[1]);
    await user.click(boxes[2]);
    expect(boxes[1]).toBeChecked();
    expect(boxes[2]).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Bitta javob' }));
    const radios = screen.getAllByRole('radio', { name: /varianti to'g'ri/ });
    expect(radios.map((r) => r.checked)).toEqual([false, true, false, false]);
  });

  it('single: radio — bittasi tanlansa boshqasi o‘chadi', async () => {
    const user = userEvent.setup();
    open();
    const radios = screen.getAllByRole('radio', { name: /varianti to'g'ri/ });
    await user.click(radios[0]);
    await user.click(radios[2]);
    expect(radios.map((r) => r.checked)).toEqual([false, false, true, false]);
  });

  it('true_false: 2 ta qulflangan variant (Rost / Yolg‘on), qo‘shish/o‘chirish yo‘q; qaytganda avvalgi variantlar tiklanadi', async () => {
    const user = userEvent.setup();
    open();
    await user.type(screen.getByLabelText('A varianti'), 'Mening varianti');
    await user.click(screen.getByRole('radio', { name: "To'g'ri / Noto'g'ri" }));
    expect(screen.getByLabelText('A varianti')).toHaveValue('Rost');
    expect(screen.getByLabelText('A varianti')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('B varianti')).toHaveValue("Yolg'on");
    expect(screen.queryByLabelText('C varianti')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Variant qo'shish/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /variantini olib tashlash/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Bitta javob' }));
    expect(screen.getByLabelText('A varianti')).toHaveValue('Mening varianti');
    expect(screen.getAllByRole('radio', { name: /varianti to'g'ri/ })).toHaveLength(4);
  });

  it('variant qo‘shish (6 gacha) va olib tashlash (2 gacha)', async () => {
    const user = userEvent.setup();
    open();
    const add = screen.getByRole('button', { name: /Variant qo'shish/ });
    await user.click(add);
    await user.click(add);
    expect(screen.getByLabelText('F varianti')).toBeInTheDocument();
    expect(add).toBeDisabled();
    for (let i = 0; i < 4; i += 1) await user.click(screen.getAllByRole('button', { name: /variantini olib tashlash/ })[0]);
    expect(screen.getAllByRole('textbox', { name: /varianti$/ })).toHaveLength(2);
    screen.getAllByRole('button', { name: /variantini olib tashlash/ }).forEach((b) => expect(b).toBeDisabled());
    expect(add).toBeEnabled();
  });
});

describe('QuestionEditorModal: validatsiya', () => {
  it('bo‘sh forma: matn, variantlar va to‘g‘ri javob xatolari; fokus birinchi xatoga; API chaqirilmaydi', async () => {
    const user = userEvent.setup();
    open();
    await save(user);
    expect(await screen.findByText("Savol matni bo'sh bo'lishi mumkin emas.")).toBeInTheDocument();
    expect(screen.getAllByText("Variant matni bo'sh bo'lishi mumkin emas.")).toHaveLength(4);
    expect(screen.getByText(/aynan 1 ta to'g'ri variantni belgilang/)).toBeInTheDocument();
    expect(textBox()).toHaveFocus();
    expect(api.createQuestion).not.toHaveBeenCalled();
  });

  it('to‘g‘ri javob belgilanmagan (single) — guruh xatosi; belgilagach xato yo‘qoladi', async () => {
    const user = userEvent.setup();
    open();
    await user.type(textBox(), 'Q');
    for (const l of ['A', 'B', 'C', 'D']) await user.type(screen.getByLabelText(`${l} varianti`), l);
    await save(user);
    const err = await screen.findByText(/aynan 1 ta to'g'ri variantni belgilang/);
    expect(err).toHaveFocus();
    await user.click(screen.getAllByRole('radio', { name: /varianti to'g'ri/ })[0]);
    expect(screen.queryByText(/aynan 1 ta to'g'ri variantni belgilang/)).not.toBeInTheDocument();
  });

  it('multiple: kamida 1 ta to‘g‘ri; true_false: to‘g‘ri tanlanmasa xato', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('radio', { name: "Ko'p javobli" }));
    await user.type(textBox(), 'Q');
    for (const l of ['A', 'B', 'C', 'D']) await user.type(screen.getByLabelText(`${l} varianti`), l);
    await save(user);
    expect(await screen.findByText(/kamida 1 ta to'g'ri variantni belgilang/)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: "To'g'ri / Noto'g'ri" }));
    await save(user);
    expect(await screen.findByText(/aynan 1 ta to'g'ri javobni belgilang/)).toBeInTheDocument();
    expect(api.createQuestion).not.toHaveBeenCalled();
  });

  it.each([['0,9', 0.9], ['0.9', 0.9], ['2.6', 2.6], ['1,5', 1.5], ['50', 50]])('ball %s kasr qabul qilinadi -> payload RAQAM %s', async (typed, expected) => {
    const user = userEvent.setup();
    api.createQuestion.mockResolvedValue(SAVED);
    open();
    await fillSingle(user);
    await user.type(screen.getByLabelText('C varianti'), 'Samarqand');
    await user.type(screen.getByLabelText('D varianti'), 'Xiva');
    const input = screen.getByLabelText(/^Ball/);
    await user.clear(input);
    await user.type(input, typed);
    await save(user);
    await waitFor(() => expect(onSaved).toHaveBeenCalled(), { timeout: 5000 });
    expect(api.createQuestion.mock.calls[0][1].points).toBe(expected);
  });

  it.each([['0.05', /0\.1 dan 100 gacha/], ['101', /0\.1 dan 100 gacha/], ['0.955', /ko'pi bilan 2 ta kasr/]])('ball %s rad etiladi (mijozda, o‘zbekcha xato)', async (typed, msg) => {
    const user = userEvent.setup();
    open();
    await fillSingle(user);
    const input = screen.getByLabelText(/^Ball/);
    await user.clear(input);
    await user.type(input, typed);
    await save(user);
    expect(await screen.findByText(msg)).toBeInTheDocument();
    expect(api.createQuestion).not.toHaveBeenCalled();
  });

  it('mavjud kasr ball tahrirlashda "0.9" bo‘lib ochiladi', () => {
    open({ ...EXISTING, points: 0.9 });
    expect(screen.getByLabelText(/^Ball/)).toHaveValue('0.9');
  });

  it.each([['0'], ['101']])('ball %s rad etiladi', async (points) => {
    const user = userEvent.setup();
    open();
    await fillSingle(user);
    const input = screen.getByLabelText(/^Ball/);
    await user.clear(input);
    await user.type(input, points);
    await save(user);
    expect(await screen.findByText(/Ball 0.1 dan 100 gacha/)).toBeInTheDocument();
    expect(api.createQuestion).not.toHaveBeenCalled();
  });
});

describe('QuestionEditorModal: formula', () => {
  it('jonli KaTeX preview, has_formula avtomatik yoqiladi; qo‘lda o‘chirilsa qoladi', async () => {
    const user = userEvent.setup();
    open();
    const sw = screen.getByRole('switch', { name: /formula bor/i });
    expect(sw).not.toBeChecked();
    expect(screen.queryByRole('group', { name: /ko'rinishi/ })).not.toBeInTheDocument();
    await user.type(textBox(), 'Yeching $x^2$');
    const preview = await screen.findByRole('group', { name: "Savol matni ko'rinishi" });
    expect(preview.querySelector('.katex')).not.toBeNull();
    expect(sw).toBeChecked();
    expect(screen.getByText(/avtomatik yoqildi/)).toBeInTheDocument();
    await user.click(sw);
    expect(sw).not.toBeChecked();
    await user.type(textBox(), ' va $y$');
    expect(sw).not.toBeChecked();
  });

  it('variantdagi formula ham preview va has_formula ni yoqadi; payload ga tushadi', async () => {
    const user = userEvent.setup();
    api.createQuestion.mockResolvedValue(SAVED);
    open();
    await user.type(textBox(), 'Qiymat?');
    await user.type(screen.getByLabelText('A varianti'), '$\\frac{1}{2}$');
    await user.type(screen.getByLabelText('B varianti'), 'ikki');
    expect(await screen.findByRole('group', { name: "A varianti ko'rinishi" })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /formula bor/i })).toBeChecked();
    await user.click(screen.getAllByRole('radio', { name: /varianti to'g'ri/ })[0]);
    // C, D bo'sh -> olib tashlaymiz
    await user.click(screen.getAllByRole('button', { name: /variantini olib tashlash/ })[3]);
    await user.click(screen.getAllByRole('button', { name: /variantini olib tashlash/ })[2]);
    await save(user);
    await waitFor(() => expect(api.createQuestion).toHaveBeenCalled());
    expect(api.createQuestion.mock.calls[0][1]).toMatchObject({ has_formula: true, question_type: 'single' });
  });
});

describe('QuestionEditorModal: saqlash', () => {
  it('yaratish: to‘g‘ri payload (order), onSaved(isNew), rasm chaqirilmaydi', async () => {
    const user = userEvent.setup();
    api.createQuestion.mockResolvedValue({ ...SAVED, id: 41 });
    open();
    await user.click(screen.getByRole('radio', { name: "Ko'p javobli" }));
    await user.type(textBox(), '  Tub sonlar?  ');
    await user.type(screen.getByLabelText('A varianti'), '2');
    await user.type(screen.getByLabelText('B varianti'), '3');
    await user.type(screen.getByLabelText('C varianti'), '4');
    await user.type(screen.getByLabelText('D varianti'), '5');
    const boxes = screen.getAllByRole('checkbox', { name: /varianti to'g'ri/ });
    await user.click(boxes[0]);
    await user.click(boxes[1]);
    await user.selectOptions(screen.getByLabelText('Qiyinlik'), "Qiyin");
    const points = screen.getByLabelText(/^Ball/);
    await user.clear(points);
    await user.type(points, '5');
    await save(user);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ ...SAVED, id: 41 }, { isNew: true, addAnother: false }));
    expect(api.createQuestion).toHaveBeenCalledWith(5, {
      question_type: 'multiple',
      text: 'Tub sonlar?',
      has_formula: false,
      difficulty: 'hard',
      points: 5,
      choices: [
        { text: '2', is_correct: true, order: 0 },
        { text: '3', is_correct: true, order: 1 },
        { text: '4', is_correct: false, order: 2 },
        { text: '5', is_correct: false, order: 3 },
      ],
    });
    expect(api.uploadQuestionImage).not.toHaveBeenCalled();
  });

  it('"Saqlash va yana qo‘shish": forma tozalanadi (tur/qiyinlik/ball saqlanadi), fokus matnga', async () => {
    const user = userEvent.setup();
    api.createQuestion.mockResolvedValue(SAVED);
    open();
    await user.click(screen.getByRole('radio', { name: "Ko'p javobli" }));
    await user.type(textBox(), 'Q');
    for (const l of ['A', 'B', 'C', 'D']) await user.type(screen.getByLabelText(`${l} varianti`), l);
    await user.click(screen.getAllByRole('checkbox', { name: /varianti to'g'ri/ })[0]);
    await user.click(screen.getByRole('button', { name: "Saqlash va yana qo'shish" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(SAVED, { isNew: true, addAnother: true }));
    await waitFor(() => expect(textBox()).toHaveValue(''));
    expect(textBox()).toHaveFocus();
    expect(screen.getByRole('radio', { name: "Ko'p javobli" })).toBeChecked();
    expect(onClose).not.toHaveBeenCalled();
    // keyingi saqlash yangi savol yaratadi (PATCH emas)
    await user.type(textBox(), 'Q2');
    for (const l of ['A', 'B', 'C', 'D']) await user.type(screen.getByLabelText(`${l} varianti`), l);
    await user.click(screen.getAllByRole('checkbox', { name: /varianti to'g'ri/ })[1]);
    await save(user);
    await waitFor(() => expect(api.createQuestion).toHaveBeenCalledTimes(2));
    expect(api.updateQuestion).not.toHaveBeenCalled();
  });

  it('saqlash paytida ikki marta yuborilmaydi', async () => {
    const user = userEvent.setup();
    const d = deferred();
    api.createQuestion.mockReturnValue(d.promise);
    open();
    await fillSingle(user);
    await user.click(screen.getAllByRole('button', { name: /variantini olib tashlash/ })[3]);
    await user.click(screen.getAllByRole('button', { name: /variantini olib tashlash/ })[2]);
    await save(user);
    await user.click(within(dialog()).getByRole('button', { name: /Saqlash$/ }));
    expect(api.createQuestion).toHaveBeenCalledTimes(1);
    d.resolve(SAVED);
  });
});

describe('QuestionEditorModal: rasm', () => {
  const twoChoices = async (user) => {
    await fillSingle(user);
    await user.click(screen.getAllByRole('button', { name: /variantini olib tashlash/ })[3]);
    await user.click(screen.getAllByRole('button', { name: /variantini olib tashlash/ })[2]);
  };

  it('yaroqli rasm tanlanadi va preview chiqadi; bekor qilinadi', async () => {
    const user = userEvent.setup();
    open();
    const input = screen.getByLabelText('Rasm tanlash');
    await user.upload(input, png());
    expect(await screen.findByAltText("Tanlangan rasm ko'rinishi")).toHaveAttribute('src', 'blob:preview');
    await user.click(screen.getByRole('button', { name: 'Tanlangan rasmni bekor qilish' }));
    expect(screen.queryByAltText("Tanlangan rasm ko'rinishi")).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('noto‘g‘ri tur (pdf) va 5 MB dan katta rasm rad etiladi', async () => {
    const user = userEvent.setup({ applyAccept: false });
    open();
    const input = screen.getByLabelText('Rasm tanlash');
    await user.upload(input, png('a.pdf', 'application/pdf'));
    expect(await screen.findByText('Faqat JPEG, PNG, GIF yoki WEBP rasm yuklash mumkin.')).toBeInTheDocument();
    expect(screen.queryByAltText("Tanlangan rasm ko'rinishi")).not.toBeInTheDocument();
    await user.upload(input, png('big.png', 'image/png', 5 * 1024 * 1024 + 1));
    expect(await screen.findByText('Rasm hajmi 5 MB dan oshmasligi kerak.')).toBeInTheDocument();
    expect(screen.queryByAltText("Tanlangan rasm ko'rinishi")).not.toBeInTheDocument();
  });

  it('ketma-ketlik: AVVAL savol, KEYIN rasm; tugagach onSaved(final)', async () => {
    const user = userEvent.setup();
    const order = [];
    api.createQuestion.mockImplementation(async () => {
      order.push('question');
      return { ...SAVED, id: 50 };
    });
    api.uploadQuestionImage.mockImplementation(async (id) => {
      order.push(`image:${id}`);
      return { ...SAVED, id: 50, image: 'http://x/media/new.png' };
    });
    open();
    await twoChoices(user);
    const file = png();
    await user.upload(screen.getByLabelText('Rasm tanlash'), file);
    await save(user);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(order).toEqual(['question', 'image:50']);
    expect(api.uploadQuestionImage).toHaveBeenCalledWith(50, file);
    expect(onSaved.mock.calls[0][0].image).toBe('http://x/media/new.png');
    expect(onSaved.mock.calls[0][1]).toMatchObject({ isNew: true });
  });

  it('rasm xatosi: savol saqlangani aniq aytiladi, oyna ochiq, takroriy savol YARATILMAYDI (PATCH + rasm)', async () => {
    const user = userEvent.setup();
    api.createQuestion.mockResolvedValue({ ...SAVED, id: 60 });
    api.uploadQuestionImage.mockRejectedValueOnce(apiError(400, { image: ['Rasm hajmi 5 MB dan oshmasligi kerak.'] }));
    open();
    await twoChoices(user);
    await user.upload(screen.getByLabelText('Rasm tanlash'), png());
    await save(user);
    const alert = await screen.findByRole('alert', { name: '' });
    expect(alert).toHaveTextContent('Savol saqlandi, lekin rasm yuklanmadi');
    expect(alert).toHaveTextContent('Rasm hajmi 5 MB dan oshmasligi kerak.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onSaved.mock.calls[0][1]).toMatchObject({ partial: true, isNew: true });
    expect(onClose).not.toHaveBeenCalled();
    // "Saqlash va yana qo'shish" yo'qoladi (savol allaqachon bor)
    expect(screen.queryByRole('button', { name: "Saqlash va yana qo'shish" })).not.toBeInTheDocument();

    api.updateQuestion.mockResolvedValue({ ...SAVED, id: 60 });
    api.uploadQuestionImage.mockResolvedValueOnce({ ...SAVED, id: 60, image: 'http://x/media/ok.png' });
    await save(user);
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(2));
    expect(api.createQuestion).toHaveBeenCalledTimes(1);
    expect(api.updateQuestion).toHaveBeenCalledWith(60, expect.any(Object));
    expect(api.uploadQuestionImage).toHaveBeenCalledTimes(2);
    expect(onSaved.mock.calls[1][1]).toMatchObject({ isNew: true, addAnother: false });
    expect(onSaved.mock.calls[1][1].partial).toBeUndefined();
  });

  it('rasm xatosidan keyin oyna dirty bo‘lsa ham tasdiqsiz yopiladi (savol saqlangan)', async () => {
    const user = userEvent.setup();
    api.createQuestion.mockResolvedValue({ ...SAVED, id: 61 });
    api.uploadQuestionImage.mockRejectedValue(apiError(500, '<html>'));
    open();
    await twoChoices(user);
    await user.upload(screen.getByLabelText('Rasm tanlash'), png());
    await save(user);
    await screen.findByText(/Savol saqlandi, lekin rasm yuklanmadi/);
    await user.click(within(dialog()).getByRole('button', { name: 'Bekor qilish' }));
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByText('Oynani yopish')).not.toBeInTheDocument();
  });
});

describe('QuestionEditorModal: tahrirlash', () => {
  it('mavjud savol yuklanadi (tur, variantlar, to‘g‘rilar, ball, rasm)', () => {
    open(EXISTING);
    expect(dialog()).toHaveAccessibleName('Savolni tahrirlash');
    expect(screen.getByRole('radio', { name: "Ko'p javobli" })).toBeChecked();
    expect(textBox()).toHaveValue('Tub sonlar $p$');
    expect(screen.getAllByRole('textbox', { name: /varianti$/ }).map((t) => t.value)).toEqual(['2', '4', '3']);
    expect(screen.getAllByRole('checkbox', { name: /varianti to'g'ri/ }).map((c) => c.checked)).toEqual([true, false, true]);
    expect(screen.getByLabelText(/^Ball/)).toHaveValue('3');
    expect(screen.getByLabelText('Qiyinlik')).toHaveValue('hard');
    expect(screen.getByRole('switch', { name: /formula bor/i })).toBeChecked();
    expect(screen.getByAltText('Savolning hozirgi rasmi')).toHaveAttribute('src', 'http://x/media/a.png');
    expect(screen.queryByRole('button', { name: "Saqlash va yana qo'shish" })).not.toBeInTheDocument();
  });

  it('saqlash PATCH (variantlar bilan); rasm tegilmasa rasm so‘rovlari yo‘q', async () => {
    const user = userEvent.setup();
    api.updateQuestion.mockResolvedValue(EXISTING);
    open(EXISTING);
    await user.clear(textBox());
    await user.type(textBox(), 'Yangi matn');
    await save(user);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(EXISTING, { isNew: false, addAnother: false }));
    expect(api.updateQuestion).toHaveBeenCalledWith(40, expect.objectContaining({ text: 'Yangi matn', question_type: 'multiple', choices: expect.any(Array) }));
    expect(api.createQuestion).not.toHaveBeenCalled();
    expect(api.uploadQuestionImage).not.toHaveBeenCalled();
    expect(api.deleteQuestionImage).not.toHaveBeenCalled();
  });

  it('rasmni olib tashlash: saqlashda avval PATCH, keyin DELETE image; bekor qilish mumkin', async () => {
    const user = userEvent.setup();
    const order = [];
    api.updateQuestion.mockImplementation(async () => {
      order.push('patch');
      return EXISTING;
    });
    api.deleteQuestionImage.mockImplementation(async () => {
      order.push('delete-image');
    });
    open(EXISTING);
    await user.click(screen.getByRole('button', { name: 'Rasmni olib tashlash' }));
    expect(screen.getByRole('status')).toHaveTextContent('Rasm saqlaganingizda olib tashlanadi');
    await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Bekor qilish' }));
    expect(screen.getByAltText('Savolning hozirgi rasmi')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rasmni olib tashlash' }));
    await save(user);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(order).toEqual(['patch', 'delete-image']);
    expect(onSaved.mock.calls[0][0].image).toBeNull();
  });

  it('rasmni almashtirish: yangi fayl yuklanadi, DELETE yo‘q', async () => {
    const user = userEvent.setup();
    api.updateQuestion.mockResolvedValue(EXISTING);
    api.uploadQuestionImage.mockResolvedValue({ ...EXISTING, image: 'http://x/media/b.png' });
    open(EXISTING);
    await user.upload(screen.getByLabelText('Rasmni almashtirish'), png('b.png'));
    await save(user);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(api.uploadQuestionImage).toHaveBeenCalledWith(40, expect.any(File));
    expect(api.deleteQuestionImage).not.toHaveBeenCalled();
  });

  it('tur o‘zgarsa variantlar baribir yuboriladi (backend talabi)', async () => {
    const user = userEvent.setup();
    api.updateQuestion.mockResolvedValue(EXISTING);
    open(EXISTING);
    await user.click(screen.getByRole('radio', { name: "To'g'ri / Noto'g'ri" }));
    await user.click(screen.getAllByRole('radio', { name: /varianti to'g'ri/ })[1]);
    await save(user);
    await waitFor(() => expect(api.updateQuestion).toHaveBeenCalled());
    expect(api.updateQuestion.mock.calls[0][1]).toMatchObject({
      question_type: 'true_false',
      choices: [
        { text: 'Rost', is_correct: false, order: 0 },
        { text: "Yolg'on", is_correct: true, order: 1 },
      ],
    });
  });
});

describe('QuestionEditorModal: backend xatolari', () => {
  const ready = async (user) => {
    await fillSingle(user);
    await user.click(screen.getAllByRole('button', { name: /variantini olib tashlash/ })[3]);
    await user.click(screen.getAllByRole('button', { name: /variantini olib tashlash/ })[2]);
  };

  it('text va points maydon xatolari maydon ostida', async () => {
    const user = userEvent.setup();
    api.createQuestion.mockRejectedValue(apiError(400, { text: ["Savol matni bo'sh bo'lishi mumkin emas."], points: ['Ball 100 dan oshmasin.'] }));
    open();
    await ready(user);
    await save(user);
    expect(await screen.findByRole('textbox', { name: /^Savol matni/ })).toHaveAccessibleDescription(/bo'sh bo'lishi mumkin emas/);
    expect(screen.getByLabelText(/^Ball/)).toHaveAccessibleDescription('Ball 100 dan oshmasin.');
    expect(textBox()).toHaveFocus();
  });

  it('choices — umumiy matn xatosi (guruh) va variant bo‘yicha xato', async () => {
    const user = userEvent.setup();
    api.createQuestion.mockRejectedValueOnce(apiError(400, { choices: ['Single savolda aniq 1 ta to\'g\'ri javob bo\'lishi kerak.'] }));
    open();
    await ready(user);
    await save(user);
    expect(await screen.findByText(/Single savolda aniq 1 ta/)).toHaveFocus();

    api.createQuestion.mockRejectedValueOnce(apiError(400, { choices: [{}, { text: ['Bu maydon 500 belgidan oshmasin.'] }] }));
    await save(user);
    expect(await screen.findByLabelText('B varianti')).toHaveAccessibleDescription('Bu maydon 500 belgidan oshmasin.');
    expect(screen.getByLabelText('A varianti')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('B varianti')).toHaveFocus();
  });

  it('409 test_not_draft — banner xabar + maslahat bilan; oyna ochiq', async () => {
    const user = userEvent.setup();
    api.createQuestion.mockRejectedValue(apiError(409, { detail: "Savollarni faqat draft holatdagi testda o'zgartirish mumkin.", code: 'test_not_draft' }));
    open();
    await ready(user);
    await save(user);
    const alert = await screen.findByText(/faqat draft holatdagi testda/);
    expect(alert).toHaveTextContent(/qoralama holatida bo'lishi kerak/);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('tarmoq xatosi — banner', async () => {
    const user = userEvent.setup();
    api.createQuestion.mockRejectedValue({ isAxiosError: true });
    open();
    await ready(user);
    await save(user);
    expect(await screen.findByText(/Serverga ulanib bo'lmadi/)).toBeInTheDocument();
  });
});

describe('QuestionEditorModal: yopish', () => {
  it('o‘zgarish yo‘q — darhol yopiladi (Esc va Bekor qilish)', async () => {
    const user = userEvent.setup();
    open();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('o‘zgarish bor — tasdiq so‘raladi: "Davom etish" yopmaydi, "Ha, yopish" yopadi', async () => {
    const user = userEvent.setup();
    open();
    await user.type(textBox(), 'yozilgan');
    await user.click(within(dialog()).getByRole('button', { name: 'Bekor qilish' }));
    const confirm = await screen.findByRole('dialog', { name: 'Oynani yopish' });
    expect(onClose).not.toHaveBeenCalled();
    await user.click(within(confirm).getByRole('button', { name: 'Davom etish' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: "Savol qo'shish" })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    const again = await screen.findByRole('dialog', { name: 'Oynani yopish' });
    await user.click(within(again).getByRole('button', { name: 'Ha, yopish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('QuestionEditorModal: a11y (axe)', () => {
  it('yangi savol, xato holati va tahrirlash', async () => {
    const user = userEvent.setup();
    const { unmount } = open();
    let v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
    await save(user);
    await screen.findByText("Savol matni bo'sh bo'lishi mumkin emas.");
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
    unmount();
    open(EXISTING);
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

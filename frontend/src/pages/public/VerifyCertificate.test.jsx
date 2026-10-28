import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import VerifyCertificate from './VerifyCertificate';
import { translate } from '../../i18n/core';
import * as certApi from '../../api/certificates';
import PublicLayout from '../../components/public/PublicLayout';
import { apiError, deferred, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

const CODE_FORMAT_ERROR = translate('public.verify.codeFormatError');

vi.mock('../../api/certificates', async () => {
  const actual = await vi.importActual('../../api/certificates');
  return { ...actual, verifyCertificate: vi.fn() };
});

const VALID = {
  valid: true,
  student_name: 'Aliyeva Zilola',
  test_title: 'Olimpiada: Matematika 7-sinf',
  subject: 'Matematika',
  score: 37.6,
  max_score: 50,
  percentage: 75.2,
  degree: 'I daraja',
  issued_at: '2026-05-04T10:30:00Z',
};

function Probe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname}</div>;
}
const renderVerify = (route, user = null) =>
  renderPage(
    <>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="verify" element={<VerifyCertificate />} />
          <Route path="verify/:code" element={<VerifyCertificate />} />
        </Route>
      </Routes>
      <Probe />
    </>,
    { user, route },
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe('/verify (kod kiritish)', () => {
  it('forma: label, hint, "Tekshirish"; so\'rov yuborilmaydi; autentifikatsiyasiz (user=null) ochiladi', async () => {
    renderVerify('/verify');
    expect(screen.getByRole('heading', { level: 1, name: 'Sertifikatni tekshirish' })).toBeInTheDocument();
    const input = screen.getByLabelText('Sertifikat kodi');
    expect(input).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Tekshirish' })).toBeInTheDocument();
    expect(certApi.verifyCertificate).not.toHaveBeenCalled();
  });

  it('kod kanonik ko\'rinishga (katta harf, chiziqsiz) keltirilib /verify/:code ga o\'tadi', async () => {
    certApi.verifyCertificate.mockResolvedValue(VALID);
    renderVerify('/verify');
    await userEvent.type(screen.getByLabelText('Sertifikat kodi'), 'abcde-fgh23');
    await userEvent.click(screen.getByRole('button', { name: 'Tekshirish' }));
    expect(screen.getByTestId('loc')).toHaveTextContent('/verify/ABCDEFGH23');
    await screen.findByText('Sertifikat haqiqiy');
    expect(certApi.verifyCertificate).toHaveBeenCalledWith('ABCDEFGH23', expect.anything());
  });

  it('juda qisqa/bo\'sh kod: xato (role=alert), so\'rov va navigatsiya yo\'q, fokus maydonda', async () => {
    renderVerify('/verify');
    await userEvent.type(screen.getByLabelText('Sertifikat kodi'), 'ab-1');
    await userEvent.click(screen.getByRole('button', { name: 'Tekshirish' }));
    expect(screen.getByRole('alert')).toHaveTextContent(CODE_FORMAT_ERROR);
    expect(screen.getByLabelText('Sertifikat kodi')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Sertifikat kodi')).toHaveFocus();
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/verify$/);
    expect(certApi.verifyCertificate).not.toHaveBeenCalled();
  });
});

describe('/verify/:code', () => {
  it('haqiqiy: "Sertifikat haqiqiy", ism, test, fan, ball (formatScore), foiz, daraja, sana', async () => {
    certApi.verifyCertificate.mockResolvedValue(VALID);
    renderVerify('/verify/abcde-fghjk');
    const card = await screen.findByRole('region', { name: /Sertifikat haqiqiy/ });
    expect(certApi.verifyCertificate).toHaveBeenCalledWith('ABCDEFGHJK', expect.anything());
    expect(within(card).getByText('Aliyeva Zilola')).toBeInTheDocument();
    expect(within(card).getByText('Olimpiada: Matematika 7-sinf')).toBeInTheDocument();
    expect(within(card).getByText('37.6 / 50')).toBeInTheDocument();
    expect(within(card).getByText('75.2%')).toBeInTheDocument();
    expect(within(card).getByText('I daraja')).toBeInTheDocument();
    expect(within(card).getByText('04.05.2026')).toBeInTheDocument();
    // kod maydoni topilgan kod bilan to'ldirilgan (chiziqcha bilan)
    expect(screen.getByLabelText('Sertifikat kodi')).toHaveValue('ABCDE-FGHJK');
  });

  it('ixtiyoriy maydonlar (fan, daraja, sana) bo\'lmasa qatorlar chiqmaydi', async () => {
    certApi.verifyCertificate.mockResolvedValue({ valid: true, student_name: 'Ali', test_title: 'Test', score: 5, max_score: 10 });
    renderVerify('/verify/ABCDEFGHJK');
    const card = await screen.findByRole('region', { name: /Sertifikat haqiqiy/ });
    expect(within(card).queryByText('Daraja')).toBeNull();
    expect(within(card).queryByText('Fan')).toBeNull();
    expect(within(card).queryByText('Berilgan sana')).toBeNull();
    expect(within(card).getByText('5 / 10')).toBeInTheDocument();
  });

  it('topilmadi: "Bunday sertifikat topilmadi" (xato emas, qayta urinish tugmasisiz)', async () => {
    certApi.verifyCertificate.mockResolvedValue({ valid: false, code: 'certificate_not_found' });
    renderVerify('/verify/ZZZZZZZZZZ');
    expect(await screen.findByRole('heading', { name: 'Bunday sertifikat topilmadi' })).toBeInTheDocument();
    expect(screen.queryByText('Sertifikat haqiqiy')).toBeNull();
    expect(screen.queryByRole('button', { name: /qayta urinish/i })).toBeNull();
  });

  it('yuklanish: skeleton (role=status, aria-busy) so\'ng natija', async () => {
    const d = deferred();
    certApi.verifyCertificate.mockReturnValue(d.promise);
    renderVerify('/verify/ABCDEFGHJK');
    expect(screen.getByText('Sertifikat tekshirilmoqda…')).toBeInTheDocument();
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    d.resolve(VALID);
    await screen.findByText('Sertifikat haqiqiy');
    expect(screen.queryByText('Sertifikat tekshirilmoqda…')).toBeNull();
  });

  it('tarmoq/429 xatosi: ErrorState + "Qayta urinish" qayta so\'raydi', async () => {
    certApi.verifyCertificate.mockRejectedValueOnce(apiError(429, { detail: 'Throttled', code: 'throttled' }, { 'retry-after': '10' }));
    certApi.verifyCertificate.mockResolvedValueOnce(VALID);
    renderVerify('/verify/ABCDEFGHJK');
    expect(await screen.findByText('Tekshirib bo‘lmadi')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/Juda ko'p urinish/);
    await userEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    await screen.findByText('Sertifikat haqiqiy');
    expect(certApi.verifyCertificate).toHaveBeenCalledTimes(2);
  });

  it('yaroqsiz kod (qisqa): so\'rov yuborilmaydi, "topilmadi" + format izohi', async () => {
    renderVerify('/verify/ab');
    expect(await screen.findByRole('heading', { name: 'Bunday sertifikat topilmadi' })).toBeInTheDocument();
    expect(screen.getByText(CODE_FORMAT_ERROR)).toBeInTheDocument();
    expect(certApi.verifyCertificate).not.toHaveBeenCalled();
  });

  it('kirgan foydalanuvchi ham ko\'radi (autentifikatsiya talab qilinmaydi, lekin ham taqiqlanmaydi)', async () => {
    certApi.verifyCertificate.mockResolvedValue(VALID);
    const { makeUser } = await import('../../test/renderApp');
    renderVerify('/verify/ABCDEFGHJK', makeUser('student'));
    await screen.findByText('Sertifikat haqiqiy');
    expect(screen.getByRole('link', { name: "Panelga o'tish" })).toBeInTheDocument();
  });

  it('a11y (axe): haqiqiy va topilmadi holati', async () => {
    certApi.verifyCertificate.mockResolvedValue(VALID);
    const { container, unmount } = renderVerify('/verify/ABCDEFGHJK');
    await screen.findByText('Sertifikat haqiqiy');
    let v = await axeViolations(container, { region: true });
    expect(v, formatViolations(v)).toEqual([]);
    unmount();

    certApi.verifyCertificate.mockResolvedValue({ valid: false, code: 'certificate_not_found' });
    const second = renderVerify('/verify/ZZZZZZZZZZ');
    await screen.findByRole('heading', { name: 'Bunday sertifikat topilmadi' });
    v = await axeViolations(second.container, { region: true });
    expect(v, formatViolations(v)).toEqual([]);
    await waitFor(() => expect(certApi.verifyCertificate).toHaveBeenCalledTimes(2));
  });
});

describe("VerifyCertificate: sinf 1-o'rin sertifikati (type=class_first)", () => {
  const CLASS_FIRST = {
    valid: true,
    type: 'class_first',
    student_name: 'Aliyeva Zilola',
    class_name: '1-blue',
    title: '1-chorak 8-hafta',
    rank: 1,
    score: 81,
    max_score: 90,
    percentage: 90,
    subjects: [
      { subject: 'Matematika', score: 45, max_points: 50 },
      { subject: 'Ona tili', score: 36, max_points: 40 },
    ],
    issued_at: '2026-05-04T10:30:00Z',
  };

  it("ism, sinf, sarlavha, 1-o'rin, jami ball/foiz, fanlar ro'yxati va sana ko'rsatiladi", async () => {
    certApi.verifyCertificate.mockResolvedValue(CLASS_FIRST);
    renderVerify('/verify/ABCDEFGHJK');
    const result = (await screen.findByText('Sertifikat haqiqiy')).closest('section');
    expect(within(result).getByText("Sinf jamlamasi bo'yicha 1-o'rin sertifikati")).toBeInTheDocument();
    const fact = (name) => within(result).getByText(name, { selector: 'dt' }).nextElementSibling;
    expect(fact(/^O.quvchi$/)).toHaveTextContent('Aliyeva Zilola');
    expect(fact('Sinf')).toHaveTextContent('1-blue');
    expect(fact('Jadval')).toHaveTextContent('1-chorak 8-hafta');
    expect(fact("O'rin")).toHaveTextContent("1-o'rin");
    expect(fact('Ball')).toHaveTextContent('81 / 90');
    expect(fact('Natija')).toHaveTextContent('90%');
    const items = within(fact('Fanlar bo‘yicha')).getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['Matematika: 45 / 50', 'Ona tili: 36 / 40']);
    expect(within(result).queryByText('Test', { selector: 'dt' })).not.toBeInTheDocument();
  });

  it("eski tur (type=attempt yoki type yo'q) o'zgarmaydi", async () => {
    certApi.verifyCertificate.mockResolvedValue({ ...VALID, type: 'attempt' });
    renderVerify('/verify/ABCDEFGHJK');
    const result = (await screen.findByText('Sertifikat haqiqiy')).closest('section');
    expect(within(result).getByText('Test', { selector: 'dt' })).toBeInTheDocument();
    expect(within(result).queryByText('Sinf', { selector: 'dt' })).not.toBeInTheDocument();
  });

  it('a11y (axe)', async () => {
    certApi.verifyCertificate.mockResolvedValue(CLASS_FIRST);
    const { container } = renderVerify('/verify/ABCDEFGHJK');
    await screen.findByText('Sertifikat haqiqiy');
    const v = await axeViolations(container, { region: true });
    expect(v, formatViolations(v)).toEqual([]);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import toast from 'react-hot-toast';
import CertificateButton from './CertificateButton';
import * as certApi from '../../api/certificates';
import { apiError, deferred } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { certificateErrorMessage } from '../../utils/certificateErrors';

vi.mock('../../api/certificates', () => ({ downloadCertificate: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('CertificateButton', () => {
  it('bosilganda PDF yuklanadi va muvaffaqiyat toast\'i chiqadi', async () => {
    certApi.downloadCertificate.mockResolvedValue('sertifikat-ABC.pdf');
    render(<CertificateButton attemptId={15} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sertifikatni yuklab olish' }));
    expect(certApi.downloadCertificate).toHaveBeenCalledWith(15);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('sertifikat-ABC.pdf'), expect.anything()));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('yuklanayotganda tugma loading (aria-busy, disabled) va ikkinchi bosish ikkinchi so\'rov yubormaydi', async () => {
    const d = deferred();
    certApi.downloadCertificate.mockReturnValue(d.promise);
    render(<CertificateButton attemptId={3} />);
    const btn = screen.getByRole('button');
    await userEvent.click(btn);
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(btn);
    expect(certApi.downloadCertificate).toHaveBeenCalledTimes(1);
    d.resolve('x.pdf');
    await waitFor(() => expect(btn).not.toBeDisabled());
  });

  it.each([
    [403, { detail: 'Natijalar hali ochilmagan.', code: 'certificate_unavailable' }, /Natijalar hali ochilmagan\..*natijalar ochilgach/is],
    [409, { detail: 'Urinish hali tugallanmagan.', code: 'attempt_not_finished' }, /Urinish hali tugallanmagan\..*testni yakunlang/is],
    [404, { detail: 'Topilmadi.' }, /^Sertifikat topilmadi\./],
  ])('%s xato: toast.error (backend xabari + maslahat)', async (status, data, pattern) => {
    certApi.downloadCertificate.mockRejectedValue(apiError(status, data));
    render(<CertificateButton attemptId={4} />);
    await userEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error.mock.calls[0][0]).toMatch(pattern);
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole('button')).not.toBeDisabled(); // qayta urinish mumkin
  });

  it('ro\'yxatdagi variant: testTitle aria-label\'da, qisqa yorliq', async () => {
    render(<CertificateButton attemptId={4} testTitle="Algebra" label="Sertifikat" size="sm" variant="ghost" />);
    expect(screen.getByRole('button', { name: 'Sertifikat: Algebra' })).toHaveTextContent('Sertifikat');
  });

  it('a11y (axe)', async () => {
    const { container } = render(<CertificateButton attemptId={1} />);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('certificateErrorMessage', () => {
  it('tarmoq xatosi — umumiy xabar', () => {
    expect(certificateErrorMessage({ isAxiosError: true, message: 'Network Error' })).toMatch(/\S/);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import toast from 'react-hot-toast';
import { Route, Routes } from 'react-router-dom';
import StudentResult from './StudentResult';
import StudentResults from './StudentResults';
import AttemptDetail from '../teacher/AttemptDetail';
import * as resultsApi from '../../api/results';
import * as studentApi from '../../api/studentTests';
import * as certApi from '../../api/certificates';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/results', () => ({ getMyResults: vi.fn(), getAttemptResult: vi.fn() }));
vi.mock('../../api/studentTests', () => ({ getStudentTest: vi.fn() }));
vi.mock('../../api/certificates', () => ({ downloadCertificate: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const student = makeUser('student', { id: 3 });
const teacher = makeUser('teacher', { id: 7 });
const attempt = (extra = {}) => ({
  id: 15,
  test: 1,
  test_title: 'Algebra',
  test_code: 'BM-AAA111',
  attempt_number: 1,
  is_completed: true,
  started_at: '2026-03-01T09:00:00Z',
  finished_at: '2026-03-01T09:20:00Z',
  duration_seconds: 1200,
  score: 37.6,
  max_score: 50,
  percentage: 75.2,
  total_questions: 2,
  show_results: 'detailed',
  configured_show_results: 'detailed',
  answers_locked: false,
  correct_answers: 1,
  questions: [],
  student: { id: 3, username: 'ali', full_name: 'Ali Valiyev' },
  ...extra,
});
const row = (id, extra = {}) => ({ ...attempt({ id }), questions: undefined, student: undefined, ...extra });

const renderResult = (state) =>
  renderPage(
    <Routes>
      <Route path="/student/results/:attemptId" element={<StudentResult />} />
    </Routes>,
    { user: student, route: { pathname: '/student/results/15', state } },
  );

beforeEach(() => {
  vi.clearAllMocks();
  resultsApi.getMyResults.mockResolvedValue(page([]));
  studentApi.getStudentTest.mockResolvedValue(null);
});
afterEach(() => vi.restoreAllMocks());

describe('StudentResult: sertifikat tugmasi', () => {
  it('certificate_available=true -> "Sertifikatni yuklab olish" (birlamchi tugma), bosilsa PDF yuklanadi', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(attempt({ certificate_available: true }));
    certApi.downloadCertificate.mockResolvedValue('sertifikat-ABC.pdf');
    renderResult();
    const btn = await screen.findByRole('button', { name: 'Sertifikatni yuklab olish' });
    expect(btn).toHaveClass('btn--primary');
    await userEvent.click(btn);
    expect(certApi.downloadCertificate).toHaveBeenCalledWith(15);
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it('certificate_available=false yoki yo\'q (eski server) -> tugma YO\'Q', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(attempt({ certificate_available: false }));
    const { unmount } = renderResult();
    await screen.findByRole('link', { name: 'Barcha natijalarim' });
    expect(screen.queryByRole('button', { name: /sertifikat/i })).toBeNull();
    expect(screen.getByRole('link', { name: 'Barcha natijalarim' })).toHaveClass('btn--primary');
    unmount();

    resultsApi.getAttemptResult.mockResolvedValue(attempt());
    renderResult();
    await screen.findByRole('link', { name: 'Barcha natijalarim' });
    expect(screen.queryByRole('button', { name: /sertifikat/i })).toBeNull();
  });

  it('submit javobidagi (router state) certificate_available birinchi chizishda ham hisobga olinadi; server javobi ustun', async () => {
    let resolveServer;
    resultsApi.getAttemptResult.mockReturnValue(new Promise((r) => (resolveServer = r)));
    renderResult({ result: attempt({ certificate_available: true }) });
    expect(await screen.findByRole('button', { name: 'Sertifikatni yuklab olish' })).toBeInTheDocument();
    resolveServer(attempt({ certificate_available: false })); // server: ochilmagan
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Sertifikatni yuklab olish' })).toBeNull());
  });

  it('403 certificate_unavailable: toast.error "Natijalar hali ochilmagan" + maslahat', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(attempt({ certificate_available: true }));
    certApi.downloadCertificate.mockRejectedValue(apiError(403, { detail: 'Natijalar hali ochilmagan.', code: 'certificate_unavailable' }));
    renderResult();
    await userEvent.click(await screen.findByRole('button', { name: 'Sertifikatni yuklab olish' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error.mock.calls[0][0]).toMatch(/Natijalar hali ochilmagan\./);
  });

  it('a11y (axe): tugma bilan', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(attempt({ certificate_available: true }));
    const { container } = renderResult();
    await screen.findByRole('button', { name: 'Sertifikatni yuklab olish' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('StudentResults: ro\'yxatda sertifikat', () => {
  const rows = [row(1, { certificate_available: true }), row(2, { certificate_available: false, test_title: 'Geometriya' }), row(3, { test_title: 'Fizika' })];
  beforeEach(() => resultsApi.getMyResults.mockImplementation(async () => page(rows)));

  it('jadval: faqat certificate_available=true qatorda "Sertifikat" tugmasi (aria-label test nomi bilan)', async () => {
    renderPage(
      <Routes>
        <Route path="/student/results" element={<StudentResults />} />
      </Routes>,
      { user: student, route: '/student/results' },
    );
    await screen.findAllByRole('row');
    const buttons = await screen.findAllByRole('button', { name: /^Sertifikat: / });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName('Sertifikat: Algebra');
    certApi.downloadCertificate.mockResolvedValue('x.pdf');
    await userEvent.click(buttons[0]);
    expect(certApi.downloadCertificate).toHaveBeenCalledWith(1);
  });

  describe('tor ekran (kartalar)', () => {
    const original = window.matchMedia;
    beforeEach(() => {
      window.matchMedia = (query) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    });
    afterEach(() => {
      window.matchMedia = original;
    });
    it('kartada ham tugma bor (faqat true uchun)', async () => {
      renderPage(
        <Routes>
          <Route path="/student/results" element={<StudentResults />} />
        </Routes>,
        { user: student, route: '/student/results' },
      );
      const list = await screen.findByRole('list', { name: 'Natijalar tarixi' });
      expect(within(list).getAllByRole('button', { name: /^Sertifikat: / })).toHaveLength(1);
    });
  });
});

describe('AttemptDetail (o\'qituvchi): sertifikat', () => {
  it('tugma doim bor (ruxsat bor), bosilsa shu urinish uchun yuklanadi', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(attempt({ id: 9, test: 5 }));
    certApi.downloadCertificate.mockResolvedValue('x.pdf');
    renderPage(<AttemptDetail />, { path: '/teacher/tests/:id/attempts/:attemptId', route: '/teacher/tests/5/attempts/9', user: teacher });
    await userEvent.click(await screen.findByRole('button', { name: 'Sertifikatni yuklab olish' }));
    expect(certApi.downloadCertificate).toHaveBeenCalledWith(9);
  });
});

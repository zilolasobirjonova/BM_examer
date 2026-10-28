import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import client from './client';
import tokenStorage from './tokenStorage';
import { getClassSummary } from './classes';
import { downloadClassFirstCertificate } from './certificates';
import { makeAdapter } from '../test/fakeAdapter';
import { parseApiError } from '../utils/extractApiError';
import { tieStudentIds } from '../utils/classSummary';

describe('sinf jamlama API', () => {
  const original = client.defaults.adapter;
  beforeEach(() => {
    tokenStorage.setTokens({ access: 'a1', refresh: 'r1' });
    URL.createObjectURL = vi.fn(() => 'blob:fake');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });
  afterEach(() => {
    client.defaults.adapter = original;
    vi.restoreAllMocks();
    tokenStorage.clear();
  });

  it('getClassSummary: tests vergul bilan, bo\'sh sarlavha/tests yuborilmaydi', async () => {
    const seen = [];
    client.defaults.adapter = async (config) => {
      seen.push({ url: config.url, params: config.params });
      return { data: { rows: [] }, status: 200, statusText: 'OK', headers: {}, config, request: {} };
    };
    await getClassSummary(4, { tests: [12, 15], title: '  1-chorak ' });
    await getClassSummary(4, { tests: [], title: '' });
    expect(seen[0]).toEqual({ url: '/classes/4/summary/', params: { tests: '12,15', title: '1-chorak' } });
    expect(seen[1]).toEqual({ url: '/classes/4/summary/', params: {} });
  });

  it('400 multiple_tests_per_subject: kod, fan va test_ids saqlanadi', async () => {
    const { adapter } = makeAdapter(() => ({ status: 400, data: { detail: 'x', code: 'multiple_tests_per_subject', subject: 'Fizika', test_ids: [1, 2] } }));
    client.defaults.adapter = adapter;
    const err = await getClassSummary(4, { tests: [1, 2] }).catch((e) => e);
    expect(parseApiError(err).code).toBe('multiple_tests_per_subject');
    expect(err.response.data.subject).toBe('Fizika');
  });

  it('sertifikat: PDF blob, student parametri; zaxira nomi; Content-Disposition nomi', async () => {
    const seen = [];
    client.defaults.adapter = async (config) => {
      seen.push({ url: config.url, params: config.params, type: config.responseType });
      return { data: new Blob(['%PDF']), status: 200, statusText: 'OK', headers: { 'content-disposition': 'attachment; filename="diplom-ABCDEFGHJK.pdf"' }, config, request: {} };
    };
    await expect(downloadClassFirstCertificate(4, { tests: [12, 15], title: '1-chorak', student: 9 })).resolves.toBe('diplom-ABCDEFGHJK.pdf');
    expect(seen[0]).toEqual({ url: '/classes/4/summary/certificate/', params: { tests: '12,15', title: '1-chorak', student: 9 }, type: 'blob' });
  });

  it('sertifikat 409 tie_for_first: Blob xato JSON\'ga qaytariladi, id\'lar o\'qiladi', async () => {
    const body = JSON.stringify({ detail: 'x', code: 'tie_for_first', first_place_student_ids: [1, 2] });
    const { adapter } = makeAdapter(() => ({ status: 409, data: new Blob([body]) }));
    client.defaults.adapter = adapter;
    const err = await downloadClassFirstCertificate(4, { tests: [1] }).catch((e) => e);
    expect(tieStudentIds(err)).toEqual([1, 2]);
  });
});

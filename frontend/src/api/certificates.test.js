import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import client, { refreshClient, setAuthFailureHandler } from './client';
import tokenStorage from './tokenStorage';
import { downloadCertificate, isPlausibleCertificateCode, normalizeCertificateCode, verifyCertificate } from './certificates';
import { makeAdapter } from '../test/fakeAdapter';
import { parseApiError } from '../utils/extractApiError';

describe('normalizeCertificateCode / isPlausibleCertificateCode', () => {
  it.each([
    ['abcde-fghjk', 'ABCDEFGHJK'],
    ['  abcde fghjk ', 'ABCDEFGHJK'],
    ['AB_CD.EF', 'ABCDEF'],
    [null, ''],
    [undefined, ''],
  ])('%j -> %j', (raw, expected) => {
    expect(normalizeCertificateCode(raw)).toBe(expected);
  });
  it('mijoz tomonidagi yengil tekshiruv: 6..12 ta harf/raqam', () => {
    expect(isPlausibleCertificateCode('ABCDE')).toBe(false);
    expect(isPlausibleCertificateCode('ABCDEF')).toBe(true);
    expect(isPlausibleCertificateCode('ABCDEFGHJKMNP')).toBe(false);
    expect(isPlausibleCertificateCode('ABCDE-FGHJK')).toBe(false); // faqat kanonik (normalize'dan keyin)
  });
});

describe('verifyCertificate (ommaviy)', () => {
  const original = client.defaults.adapter;
  const originalRefresh = refreshClient.defaults.adapter;
  let onFailure;
  beforeEach(() => {
    tokenStorage.clear();
    onFailure = vi.fn();
    setAuthFailureHandler(onFailure);
  });
  afterEach(() => {
    client.defaults.adapter = original;
    refreshClient.defaults.adapter = originalRefresh;
    setAuthFailureHandler(null);
  });

  it('200 -> ma\'lumot; Authorization YUBORILMAYDI (token bo\'lsa ham), kod URL-kodlangan', async () => {
    tokenStorage.setTokens({ access: 'a1', refresh: 'r1' });
    const { adapter, calls } = makeAdapter(() => ({ status: 200, data: { valid: true, student_name: 'Ali', score: 7.5, max_score: 10 } }));
    client.defaults.adapter = adapter;
    const data = await verifyCertificate('ABCDE23456');
    expect(data.valid).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/certificates/verify/ABCDE23456/');
    expect(calls[0].auth).toBeNull();
  });

  it('token umuman yo\'q mehmon: muammosiz (refresh/logout tsikli yo\'q)', async () => {
    const { adapter, calls } = makeAdapter(() => ({ status: 200, data: { valid: true } }));
    client.defaults.adapter = adapter;
    refreshClient.defaults.adapter = adapter;
    await verifyCertificate('ABCDE23456');
    expect(calls.map((c) => c.url)).toEqual(['/certificates/verify/ABCDE23456/']);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('404 -> {valid:false, code} (xato EMAS)', async () => {
    const { adapter } = makeAdapter(() => ({ status: 404, data: { valid: false, code: 'certificate_not_found', detail: 'Bunday sertifikat topilmadi.' } }));
    client.defaults.adapter = adapter;
    await expect(verifyCertificate('ZZZZZZ')).resolves.toEqual({ valid: false, code: 'certificate_not_found' });
  });

  it('401 kelsa ham refresh urinilmaydi va sessiya tozalanmaydi (skipAuth)', async () => {
    tokenStorage.setTokens({ access: 'a1', refresh: 'r1' });
    const { adapter, calls } = makeAdapter(() => ({ status: 401, data: { detail: 'x' } }));
    client.defaults.adapter = adapter;
    refreshClient.defaults.adapter = adapter;
    await expect(verifyCertificate('ABCDE23456')).rejects.toBeTruthy();
    expect(calls).toHaveLength(1);
    expect(tokenStorage.getRefresh()).toBe('r1');
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('429 va 5xx tashlanadi (UI "qayta urinish" ko\'rsatadi)', async () => {
    const { adapter } = makeAdapter(() => ({ status: 429, data: { detail: 'Throttled', code: 'throttled' }, headers: { 'retry-after': '12' } }));
    client.defaults.adapter = adapter;
    const err = await verifyCertificate('ABCDE23456').catch((e) => e);
    expect(parseApiError(err).status).toBe(429);
  });
});

describe('downloadCertificate', () => {
  const original = client.defaults.adapter;
  let clicked;
  beforeEach(() => {
    clicked = [];
    URL.createObjectURL = vi.fn(() => 'blob:fake');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      clicked.push(this.download);
    });
    tokenStorage.setTokens({ access: 'a1', refresh: 'r1' });
  });
  afterEach(() => {
    client.defaults.adapter = original;
    vi.restoreAllMocks();
    tokenStorage.clear();
  });

  it('PDF blob JWT bilan so\'raladi va Content-Disposition nomi bilan saqlanadi', async () => {
    const { adapter, calls } = makeAdapter(() => ({ status: 200, data: new Blob(['%PDF']), headers: { 'content-disposition': 'attachment; filename="sertifikat-ABCDEFGHJK.pdf"' } }));
    client.defaults.adapter = adapter;
    await expect(downloadCertificate(15)).resolves.toBe('sertifikat-ABCDEFGHJK.pdf');
    expect(calls[0].url).toBe('/results/attempt/15/certificate/');
    expect(calls[0].auth).toBe('Bearer a1');
    expect(clicked).toEqual(['sertifikat-ABCDEFGHJK.pdf']);
  });

  it('CORS sarlavhani ochmasa — zaxira nom sertifikat-{id}.pdf', async () => {
    const { adapter } = makeAdapter(() => ({ status: 200, data: new Blob(['%PDF']), headers: {} }));
    client.defaults.adapter = adapter;
    await expect(downloadCertificate(7)).resolves.toBe('sertifikat-7.pdf');
  });

  it('403 certificate_unavailable: Blob xato JSON\'ga qaytariladi (kod saqlanadi)', async () => {
    const body = JSON.stringify({ detail: 'Natijalar hali ochilmagan.', code: 'certificate_unavailable' });
    const { adapter } = makeAdapter(() => ({ status: 403, data: new Blob([body]) }));
    client.defaults.adapter = adapter;
    const err = await downloadCertificate(7).catch((e) => e);
    const parsed = parseApiError(err);
    expect(parsed.status).toBe(403);
    expect(parsed.code).toBe('certificate_unavailable');
    expect(parsed.hint).toMatch(/natijalar ochilgach/i);
  });
});

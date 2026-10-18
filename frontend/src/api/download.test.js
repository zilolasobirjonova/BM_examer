import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadFile, filenameFromDisposition } from './download';
import client from './client';
import { parseApiError } from '../utils/extractApiError';
import { makeAdapter } from '../test/fakeAdapter';

describe('filenameFromDisposition', () => {
  it.each([
    ['attachment; filename="BM-1_questions.xlsx"', 'BM-1_questions.xlsx'],
    ['attachment; filename=plain.docx', 'plain.docx'],
    ["attachment; filename*=UTF-8''savollar%20ro%27yxati.xlsx", "savollar ro'yxati.xlsx"],
    ['attachment; filename="a.xlsx"; filename*=UTF-8\'\'b.xlsx', 'b.xlsx'],
    ['attachment; filename="../../etc/passwd"', '.._.._etc_passwd'],
    ['attachment', null],
    ['', null],
    [undefined, null],
  ])('%j -> %j', (header, expected) => {
    expect(filenameFromDisposition(header)).toBe(expected);
  });
});

describe('downloadFile', () => {
  let created;
  let clicked;
  const original = client.defaults.adapter;

  beforeEach(() => {
    created = [];
    clicked = [];
    URL.createObjectURL = vi.fn((blob) => {
      created.push(blob);
      return 'blob:fake';
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      clicked.push({ href: this.href, download: this.download });
    });
  });
  afterEach(() => {
    client.defaults.adapter = original;
    vi.restoreAllMocks();
  });

  it('blob so‘rov (params bilan), Content-Disposition dagi nom bilan saqlaydi', async () => {
    const { adapter, calls } = makeAdapter(async () => ({
      status: 200,
      data: new Blob(['x']),
      headers: { 'content-disposition': 'attachment; filename="BM-9_questions.docx"' },
    }));
    client.defaults.adapter = adapter;
    const name = await downloadFile('/questions/export/9/', { params: { format: 'docx', extra: '' }, fallbackName: 'fallback.docx' });
    expect(name).toBe('BM-9_questions.docx');
    expect(calls[0].url).toBe('/questions/export/9/');
    expect(clicked).toEqual([{ href: 'blob:fake', download: 'BM-9_questions.docx' }]);
    expect(created).toHaveLength(1);
  });

  it('sarlavha o‘qilmasa (CORS expose yo‘q) fallback nom', async () => {
    const { adapter } = makeAdapter(async () => ({ status: 200, data: new Blob(['x']), headers: {} }));
    client.defaults.adapter = adapter;
    expect(await downloadFile('/x/', { fallbackName: 'BM-1_questions.xlsx' })).toBe('BM-1_questions.xlsx');
    expect(clicked[0].download).toBe('BM-1_questions.xlsx');
  });

  it('xatoda Blob javob JSON ga aylantiriladi (parseApiError xabarni o‘qiy oladi) va hech narsa saqlanmaydi', async () => {
    const { adapter } = makeAdapter(async () => ({
      status: 404,
      data: new Blob([JSON.stringify({ detail: 'Topilmadi.', code: 'not_found' })]),
    }));
    client.defaults.adapter = adapter;
    const err = await downloadFile('/x/', { fallbackName: 'a.xlsx' }).catch((e) => e);
    expect(parseApiError(err).message).toBe('Topilmadi.');
    expect(clicked).toEqual([]);
  });
});

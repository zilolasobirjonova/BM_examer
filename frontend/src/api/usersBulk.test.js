import { beforeEach, describe, expect, it } from 'vitest';
import client from './client';
import { BULK_TIMEOUT_MS, bulkCreateStudents, createUser, resetPassword } from './users';
import { makeAdapter } from '../test/fakeAdapter';
import { accountsToCsv, accountsToTsv, csvCell, validateBulkFile } from '../utils/bulkStudents';

function install(handler) {
  const captured = [];
  const { adapter, calls } = makeAdapter((call) => handler(call));
  client.defaults.adapter = async (config) => {
    captured.push(config);
    return adapter(config);
  };
  return { calls, captured };
}

beforeEach(() => {
  client.defaults.adapter = undefined;
});

describe('users API (Bosqich 9b)', () => {
  it('resetPassword: POST /users/{id}/reset-password/', async () => {
    const { calls } = install(() => ({ status: 200, data: { temporary_password: 'x' } }));
    const data = await resetPassword(5);
    expect(calls[0]).toMatchObject({ method: 'post', url: '/users/5/reset-password/' });
    expect(data.temporary_password).toBe('x');
  });

  it('createUser: POST /users/ (parol yuborilmaydi)', async () => {
    const { calls } = install(() => ({ status: 201, data: { id: 1 } }));
    await createUser({ username: 'a', role: 'student' });
    expect(calls[0]).toMatchObject({ method: 'post', url: '/users/', data: { username: 'a', role: 'student' } });
  });

  it('bulkCreateStudents json: FormData maydonlari, 5 daqiqa timeout, responseType json', async () => {
    const { captured } = install(() => ({ status: 201, data: { created: 1, class_added: 1, accounts: [] } }));
    const file = new File(['full_name\nA B'], 'a.csv');
    const res = await bulkCreateStudents({ file, classId: 3, nameOrder: 'first_last', response: 'json' });
    const cfg = captured[0];
    expect(cfg.timeout).toBe(BULK_TIMEOUT_MS);
    expect(BULK_TIMEOUT_MS).toBeGreaterThanOrEqual(300000);
    expect(cfg.responseType).toBe('json');
    expect(cfg.data).toBeInstanceOf(FormData);
    expect(cfg.data.get('file').name).toBe('a.csv');
    expect(cfg.data.get('class_id')).toBe('3');
    expect(cfg.data.get('name_order')).toBe('first_last');
    expect(cfg.data.get('response')).toBe('json');
    expect(res).toEqual({ kind: 'json', data: { created: 1, class_added: 1, accounts: [] } });
  });

  it('class_id berilmasa yuborilmaydi; umumiy timeout o\'zgarmaydi', async () => {
    const { captured } = install(() => ({ status: 201, data: { created: 0, class_added: 0, accounts: [] } }));
    await bulkCreateStudents({ file: new File(['x'], 'a.csv') });
    expect(captured[0].data.has('class_id')).toBe(false);
    expect(client.defaults.timeout).toBeLessThan(BULK_TIMEOUT_MS);
  });

  it('xlsx: blob + fayl nomi (Content-Disposition) + X-Created-Count', async () => {
    const blob = new Blob(['PK']);
    const { captured } = install(() => ({
      status: 201,
      data: blob,
      headers: { 'content-disposition': 'attachment; filename="oquvchilar_2026-10-21.xlsx"', 'x-created-count': '12' },
    }));
    const res = await bulkCreateStudents({ file: new File(['x'], 'a.csv'), response: 'xlsx' });
    expect(captured[0].responseType).toBe('blob');
    expect(res).toEqual({ kind: 'xlsx', blob, filename: 'oquvchilar_2026-10-21.xlsx', created: 12 });
  });

  it('xlsx rejimida xato javobi (Blob) JSON ga qaytariladi (import_errors o\'qiladi)', async () => {
    const body = { detail: 'Import bekor qilindi.', code: 'import_errors', errors: [{ row: 2, errors: ['x'] }] };
    install(() => ({ status: 400, data: new Blob([JSON.stringify(body)]) }));
    const err = await bulkCreateStudents({ file: new File(['x'], 'a.csv'), response: 'xlsx' }).catch((e) => e);
    expect(err.response.data).toEqual(body);
  });
});

describe('utils/bulkStudents', () => {
  it('validateBulkFile', () => {
    expect(validateBulkFile(null)).toBe('');
    expect(validateBulkFile(new File(['x'], 'a.XLSX'))).toBe('');
    expect(validateBulkFile(new File(['x'], 'a.csv'))).toBe('');
    expect(validateBulkFile(new File(['x'], 'a.xls'))).toMatch(/xlsx yoki \.csv/);
    expect(validateBulkFile(new File([], 'a.csv'))).toBe("Fayl bo'sh.");
    expect(validateBulkFile({ name: 'a.csv', size: 2 * 1024 * 1024 + 1 })).toMatch(/2 MB/);
    expect(validateBulkFile({ name: 'a.csv', size: 2 * 1024 * 1024 })).toBe('');
  });

  it('CSV: BOM, qo\'shtirnoq, formula-injection himoyasi', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    const csv = accountsToCsv([{ row: 2, full_name: 'Oʻrinova Dilnoza', username: 'o.d', temporary_password: 'Pw1' }]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('2,Oʻrinova Dilnoza,o.d,Pw1');
    expect(csv.split('\r\n')).toHaveLength(3);
  });

  it('TSV: tab/qator belgilari tozalanadi', () => {
    const tsv = accountsToTsv([{ row: 2, full_name: 'A\tB', username: 'u', temporary_password: 'p' }]);
    expect(tsv.split('\n')[1]).toBe('2\tA B\tu\tp');
  });
});

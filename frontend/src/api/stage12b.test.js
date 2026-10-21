import { afterEach, describe, expect, it } from 'vitest';
import client from './client';
import { register, updateProfile } from './auth';
import { createTest, listTests, updateTest } from './tests';
import { getTestByCode, registerTabSwitch } from './studentTests';
import { bulkCreateStudents } from './users';

// Bosqich 12b API modullari: daraja (grade_level / grade_levels / grade filtri) va oynadan chiqish (tab-switch).
const original = client.defaults.adapter;
afterEach(() => {
  client.defaults.adapter = original;
});

function record(responseData = {}) {
  const calls = [];
  client.defaults.adapter = async (config) => {
    calls.push({
      method: config.method,
      url: config.url,
      params: config.params,
      body: config.data,
      data: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
    });
    return { data: responseData, status: 200, statusText: 'OK', headers: {}, config, request: {} };
  };
  return calls;
}

describe('daraja: auth', () => {
  it('register: grade_level payloadda yuboriladi', async () => {
    const calls = record({ id: 1 });
    await register({ username: 'a', password: 'x', role: 'student', grade_level: 7 });
    expect(calls[0]).toMatchObject({ method: 'post', url: '/auth/register/', data: { grade_level: 7 } });
  });

  it('updateProfile: {grade_level: 5} va tozalash {grade_level: null} (null saqlanadi)', async () => {
    const calls = record({ grade_level: null });
    await updateProfile({ grade_level: 5 });
    await updateProfile({ grade_level: null });
    expect(calls[0]).toMatchObject({ method: 'put', url: '/auth/profile/', data: { grade_level: 5 } });
    expect(calls[1].data).toEqual({ grade_level: null });
  });
});

describe('daraja: testlar', () => {
  it('createTest / updateTest: grade_levels o‘zgarishsiz uzatiladi', async () => {
    const calls = record({ id: 3 });
    await createTest({ title: 'T', grade_levels: [5, 6] });
    await updateTest(3, { title: 'T', grade_levels: [] });
    expect(calls[0]).toMatchObject({ method: 'post', url: '/tests/', data: { grade_levels: [5, 6] } });
    expect(calls[1]).toMatchObject({ method: 'put', url: '/tests/3/', data: { grade_levels: [] } });
  });

  it('listTests: ?grade= param uzatiladi, bo‘sh grade yuborilmaydi (cleanParams)', async () => {
    const calls = record({ count: 0, results: [] });
    await listTests({ grade: 5, page: 1 });
    await listTests({ grade: '', page: 1 });
    expect(calls[0].params).toMatchObject({ grade: 5 });
    expect(calls[1].params).not.toHaveProperty('grade');
  });

  it('getTestByCode: kod URL-kodlanadi', async () => {
    const calls = record({ id: 4 });
    await getTestByCode('BM-A1B2C3');
    expect(calls[0]).toMatchObject({ method: 'get', url: '/tests/by-code/BM-A1B2C3/' });
  });
});

describe('ommaviy import: daraja', () => {
  it('gradeLevel -> form maydon `grade_level`; berilmasa yuborilmaydi', async () => {
    const calls = record({ created: 0, class_added: 0, accounts: [] });
    await bulkCreateStudents({ file: new File(['x'], 'a.csv'), gradeLevel: 8, response: 'json' });
    await bulkCreateStudents({ file: new File(['x'], 'a.csv'), response: 'json' });
    expect(calls[0].body).toBeInstanceOf(FormData);
    expect(calls[0].body.get('grade_level')).toBe('8');
    expect(calls[1].body.has('grade_level')).toBe(false);
  });
});

describe('tab-switch', () => {
  it('registerTabSwitch: POST /tests/{id}/tab-switch/ va javob shakli (limit/remaining/auto_submitted/result) o‘zgarishsiz', async () => {
    const payload = { detail: 'x', tab_switches: 2, limit: 2, remaining: 0, auto_submitted: true, result: { id: 9, submit_reason: 'leave_limit' } };
    const calls = record(payload);
    const res = await registerTabSwitch(5);
    expect(calls[0]).toMatchObject({ method: 'post', url: '/tests/5/tab-switch/' });
    expect(res).toEqual(payload);
  });
});

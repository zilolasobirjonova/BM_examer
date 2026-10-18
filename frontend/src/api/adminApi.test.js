import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import client from './client';
import { cleanParams } from './http';
import { deleteSubject, createSubject, listSubjects, updateSubject } from './subjects';
import { getTest, listTestQuestions, listTests } from './tests';
import { getTestResults, getResultsStats } from './results';
import { deleteUser, getUserStats, listUsers, updateUser } from './users';
import { makeAdapter } from '../test/fakeAdapter';

let calls;
let original;

beforeEach(() => {
  const { adapter, calls: c } = makeAdapter(() => ({ status: 200, data: { ok: true } }));
  calls = c;
  original = client.defaults.adapter;
  client.defaults.adapter = adapter;
});
afterEach(() => {
  client.defaults.adapter = original;
});

describe('cleanParams', () => {
  it('bo‘sh qiymatlarni tashlaydi, 0 va false ni saqlaydi', () => {
    expect(cleanParams({ a: '', b: null, c: undefined, d: 0, e: false, f: 'x' })).toEqual({ d: 0, e: false, f: 'x' });
  });
});

describe('admin API qatlami', () => {
  it('listUsers: parametrlar so‘rovga o‘tadi, bo‘sh filtrlar tushib qoladi, signal uzatiladi', async () => {
    const controller = new AbortController();
    let seen;
    client.defaults.adapter = async (config) => {
      seen = config;
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config, request: {} };
    };
    await listUsers({ page: 2, page_size: 10, search: '', role: 'teacher', is_active: '', ordering: '-created_at' }, { signal: controller.signal });
    expect(seen.url).toBe('/users/');
    expect(seen.params).toEqual({ page: 2, page_size: 10, role: 'teacher', ordering: '-created_at' });
    expect(seen.signal).toBe(controller.signal);
  });

  it('URL va metodlar', async () => {
    await getUserStats();
    await updateUser(5, { first_name: 'A', is_active: false });
    await deleteUser(5);
    await listSubjects({ page: 1 });
    await createSubject({ name: 'Fizika' });
    await updateSubject(3, { name: 'X' });
    await deleteSubject(3);
    await listTests({ status: 'active' });
    await getTest(9);
    await listTestQuestions(9, { page: 1 });
    await getTestResults(9, { page: 1 });
    await getResultsStats();
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'get /users/stats/',
      'put /users/5/',
      'delete /users/5/',
      'get /subjects/',
      'post /subjects/',
      'put /subjects/3/',
      'delete /subjects/3/',
      'get /tests/',
      'get /tests/9/',
      'get /tests/9/questions/',
      'get /results/test/9/',
      'get /results/stats/',
    ]);
  });

  it('updateUser is_active=false va bo‘sh email ni YUBORADI', async () => {
    await updateUser(5, { email: '', is_active: false });
    expect(calls[0].data).toEqual({ email: '', is_active: false });
  });
});

describe('o‘qituvchi so‘rovi API (2-bosqich)', () => {
  it('approveTeacher / rejectTeacher / requestTeacher to‘g‘ri URL va POST', async () => {
    const { approveTeacher, rejectTeacher } = await import('./users');
    const { requestTeacher } = await import('./auth');
    await approveTeacher(7);
    await rejectTeacher(8);
    await requestTeacher();
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'post /users/7/approve-teacher/',
      'post /users/8/reject-teacher/',
      'post /auth/request-teacher/',
    ]);
  });

  it('listUsers teacher_request parametrini yuboradi, bo‘shini tashlaydi', async () => {
    let seen;
    client.defaults.adapter = async (config) => {
      seen = config;
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config, request: {} };
    };
    await listUsers({ teacher_request: 'pending' });
    expect(seen.params).toEqual({ teacher_request: 'pending' });
    await listUsers({ teacher_request: '' });
    expect(seen.params).toEqual({});
  });
});

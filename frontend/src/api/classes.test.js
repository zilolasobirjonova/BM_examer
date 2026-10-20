import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import client from './client';
import { addStudents, createClass, deleteClass, getClass, listClasses, listStudents, removeStudent, removeStudents, updateClass } from './classes';
import { assignTest, listTests } from './tests';
import { getTestResults, resultsExportUrl } from './results';

let seen;
let original;

beforeEach(() => {
  seen = [];
  original = client.defaults.adapter;
  client.defaults.adapter = async (config) => {
    seen.push(config);
    return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config, request: {} };
  };
});
afterEach(() => {
  client.defaults.adapter = original;
});

const last = () => seen.at(-1);
const body = () => (typeof last().data === 'string' ? JSON.parse(last().data) : last().data);

describe('classes API', () => {
  it('listClasses: GET /classes/, bo‘sh parametrlar tashlanadi, signal uzatiladi', async () => {
    const ctrl = new AbortController();
    await listClasses({ search: 'a', owner: '', page: 2, ordering: '-created_at' }, { signal: ctrl.signal });
    expect([last().method, last().url]).toEqual(['get', '/classes/']);
    expect(last().params).toEqual({ search: 'a', page: 2, ordering: '-created_at' });
    expect(last().signal).toBe(ctrl.signal);
  });

  it('getClass / createClass / updateClass (PATCH) / deleteClass', async () => {
    await getClass(4);
    expect([last().method, last().url]).toEqual(['get', '/classes/4/']);
    await createClass({ name: '9-A', description: '' });
    expect([last().method, last().url]).toEqual(['post', '/classes/']);
    expect(body()).toEqual({ name: '9-A', description: '' });
    await updateClass(4, { name: '9-B' });
    expect([last().method, last().url]).toEqual(['patch', '/classes/4/']);
    expect(body()).toEqual({ name: '9-B' });
    await deleteClass(4);
    expect([last().method, last().url]).toEqual(['delete', '/classes/4/']);
  });

  it('a‘zolar: listStudents, addStudents, removeStudent, removeStudents', async () => {
    await listStudents(4, { search: 'ali', ordering: '-joined_at', page: 3 });
    expect([last().method, last().url]).toEqual(['get', '/classes/4/students/']);
    expect(last().params).toEqual({ search: 'ali', ordering: '-joined_at', page: 3 });
    await addStudents(4, { usernames: ['a', 'b'] });
    expect([last().method, last().url]).toEqual(['post', '/classes/4/students/']);
    expect(body()).toEqual({ usernames: ['a', 'b'] });
    await removeStudent(4, 17);
    expect([last().method, last().url]).toEqual(['delete', '/classes/4/students/17/']);
    await removeStudents(4, [1, 2]);
    expect([last().method, last().url]).toEqual(['post', '/classes/4/students/remove/']);
    expect(body()).toEqual({ student_ids: [1, 2] });
  });
});

describe('tests/results API (Bosqich 8)', () => {
  it('assignTest: POST /tests/{id}/assign/', async () => {
    await assignTest(9, { access: 'classes', class_ids: [1, 2] });
    expect([last().method, last().url]).toEqual(['post', '/tests/9/assign/']);
    expect(body()).toEqual({ access: 'classes', class_ids: [1, 2] });
  });

  it('listTests access filtri parametrga o‘tadi', async () => {
    await listTests({ access: 'classes', page_size: 100 });
    expect(last().params).toEqual({ access: 'classes', page_size: 100 });
  });

  it('getTestResults class parametri; bo‘sh class yuborilmaydi', async () => {
    await getTestResults(5, { class: '3', page: 1 });
    expect(last().params).toEqual({ class: '3', page: 1 });
    await getTestResults(5, { class: '', page: 1 });
    expect(last().params).toEqual({ page: 1 });
    expect(resultsExportUrl(5)).toBe('/results/test/5/export/');
  });
});

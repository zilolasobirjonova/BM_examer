import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import client, { UPLOAD_TIMEOUT_MS } from './client';
import { activateTest, completeTest, createTest, deleteTest, updateTest } from './tests';
import {
  createQuestion,
  deleteQuestion,
  deleteQuestionImage,
  exportUrl,
  importQuestions,
  updateQuestion,
  uploadQuestionImage,
} from './questions';
import { createSubject } from './subjects';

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

describe('teacher API: testlar', () => {
  it('createTest POST /tests/', async () => {
    await createTest({ title: 'A', subject: 1 });
    expect([last().method, last().url]).toEqual(['post', '/tests/']);
    expect(body()).toEqual({ title: 'A', subject: 1 });
  });
  it('updateTest PUT (to‘liq)', async () => {
    await updateTest(5, { title: 'B' });
    expect([last().method, last().url]).toEqual(['put', '/tests/5/']);
  });
  it('deleteTest / activateTest / completeTest', async () => {
    await deleteTest(5);
    expect([last().method, last().url]).toEqual(['delete', '/tests/5/']);
    await activateTest(5);
    expect([last().method, last().url]).toEqual(['post', '/tests/5/activate/']);
    await completeTest(5);
    expect([last().method, last().url]).toEqual(['post', '/tests/5/complete/']);
  });
  it('createSubject POST /subjects/', async () => {
    await createSubject({ name: 'Fizika' });
    expect([last().method, last().url]).toEqual(['post', '/subjects/']);
  });
});

describe('teacher API: savollar', () => {
  it('createQuestion / updateQuestion (PATCH) / deleteQuestion', async () => {
    await createQuestion(3, { text: 'q' });
    expect([last().method, last().url]).toEqual(['post', '/tests/3/questions/']);
    await updateQuestion(9, { text: 'w' });
    expect([last().method, last().url]).toEqual(['patch', '/questions/9/']);
    await deleteQuestion(9);
    expect([last().method, last().url]).toEqual(['delete', '/questions/9/']);
  });

  it('uploadQuestionImage: multipart `image`, uzun timeout', async () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    await uploadQuestionImage(9, file);
    expect([last().method, last().url]).toEqual(['post', '/questions/9/image/']);
    expect(last().data).toBeInstanceOf(FormData);
    expect(last().data.get('image')).toBe(file);
    expect(last().timeout).toBe(UPLOAD_TIMEOUT_MS);
    await deleteQuestionImage(9);
    expect([last().method, last().url]).toEqual(['delete', '/questions/9/image/']);
  });

  it('importQuestions: multipart file + test_id', async () => {
    const file = new File(['x'], 'q.xlsx');
    await importQuestions(4, file);
    expect([last().method, last().url]).toEqual(['post', '/questions/import/']);
    expect(last().data.get('file')).toBe(file);
    expect(last().data.get('test_id')).toBe('4');
    expect(last().timeout).toBe(UPLOAD_TIMEOUT_MS);
  });

  it('exportUrl', () => {
    expect(exportUrl(7)).toBe('/questions/export/7/');
  });
});

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import client from './client';
import { addBankToTest, createBank, createBankQuestion, deleteBank, getBank, listBankQuestions, listBanks, updateBank } from './banks';
import { getAttemptResult, getTestResults, resultsExportUrl } from './results';
import { importBankQuestions } from './questions';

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

describe('results API', () => {
  it('getTestResults bo‘sh parametrlarni tashlaydi', async () => {
    await getTestResults(5, { page: 2, search: '', ordering: '-percentage' });
    expect(last().url).toBe('/results/test/5/');
    expect(last().params).toEqual({ page: 2, ordering: '-percentage' });
  });
  it('getAttemptResult va eksport yo‘li', async () => {
    await getAttemptResult(9);
    expect(last().url).toBe('/results/attempt/9/');
    expect(resultsExportUrl(5)).toBe('/results/test/5/export/');
  });
});

describe('banks API', () => {
  it('ro‘yxat / tafsilot', async () => {
    await listBanks({ subject: 2, search: '' });
    expect([last().method, last().url, last().params]).toEqual(['get', '/question-banks/', { subject: 2 }]);
    await getBank(3);
    expect(last().url).toBe('/question-banks/3/');
  });
  it('yaratish / PATCH / o‘chirish', async () => {
    await createBank({ name: 'A', subject: 1 });
    expect([last().method, last().url]).toEqual(['post', '/question-banks/']);
    expect(body()).toEqual({ name: 'A', subject: 1 });
    await updateBank(3, { name: 'B' });
    expect([last().method, last().url]).toEqual(['patch', '/question-banks/3/']);
    await deleteBank(3);
    expect([last().method, last().url]).toEqual(['delete', '/question-banks/3/']);
  });
  it('bank savollari: ro‘yxat va yaratish', async () => {
    await listBankQuestions(3, { page: 1, question_type: 'single' });
    expect(last().url).toBe('/question-banks/3/questions/');
    await createBankQuestion(3, { text: 'q' });
    expect([last().method, last().url]).toEqual(['post', '/question-banks/3/questions/']);
  });
  it('addBankToTest: question_ids faqat berilsa yuboriladi', async () => {
    await addBankToTest(3, { testId: 7, questionIds: [1, 2] });
    expect(last().url).toBe('/question-banks/3/add-to-test/');
    expect(body()).toEqual({ test_id: 7, question_ids: [1, 2] });
    await addBankToTest(3, { testId: 7 });
    expect(body()).toEqual({ test_id: 7 });
  });
  it('importBankQuestions: bank_id (test_id emas)', async () => {
    const file = new File(['x'], 'q.xlsx');
    await importBankQuestions(3, file);
    expect(last().url).toBe('/questions/import/');
    expect(last().data.get('bank_id')).toBe('3');
    expect(last().data.has('test_id')).toBe(false);
    expect(last().data.get('file')).toBeInstanceOf(File);
  });
});

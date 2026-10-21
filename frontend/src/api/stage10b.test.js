import { describe, expect, it } from 'vitest';
import client from './client';
import { getQuestionsStats } from './results';
import { duplicateTest, reorderTestQuestions } from './tests';
import { duplicateQuestion } from './questions';
import { reorderBankQuestions } from './banks';

function record(responseData = {}) {
  const calls = [];
  client.defaults.adapter = async (config) => {
    calls.push({ method: config.method, url: config.url, params: config.params, data: config.data ? JSON.parse(config.data) : undefined });
    return { data: responseData, status: 200, statusText: 'OK', headers: {}, config, request: {} };
  };
  return calls;
}

describe('Bosqich 10b API modullari', () => {
  it('getQuestionsStats: bo‘sh parametrlar yuborilmaydi', async () => {
    const calls = record({ questions: [] });
    await getQuestionsStats(5, { class: '', ordering: '-error_rate' });
    expect(calls[0]).toMatchObject({ method: 'get', url: '/results/test/5/questions-stats/', params: { ordering: '-error_rate' } });
    await getQuestionsStats(5, { class: '3', ordering: 'order' });
    expect(calls[1].params).toEqual({ class: '3', ordering: 'order' });
  });

  it('reorderTestQuestions / reorderBankQuestions: {order} yuboriladi', async () => {
    const calls = record({ order: [2, 1] });
    expect(await reorderTestQuestions(5, [2, 1])).toEqual({ order: [2, 1] });
    await reorderBankQuestions(8, [2, 1]);
    expect(calls[0]).toMatchObject({ method: 'post', url: '/tests/5/questions/reorder/', data: { order: [2, 1] } });
    expect(calls[1]).toMatchObject({ method: 'post', url: '/question-banks/8/questions/reorder/', data: { order: [2, 1] } });
  });

  it('duplicateQuestion / duplicateTest', async () => {
    const calls = record({ id: 9 });
    await duplicateQuestion(4);
    await duplicateTest(5, { title: 'X (nusxa)' });
    await duplicateTest(5);
    expect(calls[0]).toMatchObject({ method: 'post', url: '/questions/4/duplicate/' });
    expect(calls[1]).toMatchObject({ url: '/tests/5/duplicate/', data: { title: 'X (nusxa)' } });
    expect(calls[2].data).toEqual({});
  });
});

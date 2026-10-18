import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import AutosaveEngine, { classifyError } from './autosaveEngine';
import useAutosave from './useAutosave';
import { apiError, deferred } from '../test/renderPage';
import { loadPending } from '../utils/attemptStore';

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

const flushMicro = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
};

function makeEngine(saveFn, opts = {}) {
  const engine = new AutosaveEngine({ saveFn, debounceMs: 300, retryDelays: [1000, 2000, 4000], ...opts });
  engine.start();
  return engine;
}

describe('classifyError', () => {
  it('tarmoq/5xx/429 — qayta urinish; 400 — doimiy; fatal kodlar; bekor qilish', () => {
    expect(classifyError({ isAxiosError: true }).kind).toBe('retry');
    expect(classifyError(apiError(500, {})).kind).toBe('retry');
    expect(classifyError(apiError(429, {}, { 'retry-after': '3' })).kind).toBe('retry');
    expect(classifyError(apiError(400, { code: 'too_many_choices', detail: 'x' })).kind).toBe('permanent');
    expect(classifyError(apiError(400, { code: 'time_expired', detail: 'x' })).kind).toBe('fatal');
    expect(classifyError(apiError(409, { code: 'test_not_active', detail: 'x' })).kind).toBe('fatal');
    expect(classifyError(apiError(400, { code: 'already_submitted', detail: 'x' })).kind).toBe('fatal');
    expect(classifyError({ code: 'ERR_CANCELED' }).kind).toBe('aborted');
  });
});

describe('AutosaveEngine', () => {
  it('tanlov darhol (optimistik) ko‘rinadi, javobdan keyin "saved"', async () => {
    const d = deferred();
    const save = vi.fn(() => d.promise);
    const engine = makeEngine(save);
    engine.set(1, [10]);
    expect(engine.getSnapshot().answers).toEqual({ 1: [10] });
    expect(engine.getSnapshot().statuses[1]).toBe('saving');
    expect(save).toHaveBeenCalledWith(1, [10], expect.objectContaining({ signal: expect.any(AbortSignal) }));
    d.resolve({});
    await flushMicro();
    expect(engine.getSnapshot().statuses[1]).toBe('saved');
    expect(engine.getSnapshot().unsaved).toBe(0);
  });

  it('bitta savol uchun so‘rovlar KETMA-KET va oxirgi qiymat yutadi (eski javob yangisini bosmaydi)', async () => {
    const ds = [deferred(), deferred(), deferred()];
    const calls = [];
    const save = vi.fn((q, ids) => {
      calls.push(ids);
      return ds[calls.length - 1].promise;
    });
    const engine = makeEngine(save);
    engine.set(1, [10]);
    engine.set(1, [11]);
    engine.set(1, [12]);
    expect(save).toHaveBeenCalledTimes(1); // birinchi javob kelguncha yangisi yuborilmaydi
    ds[0].resolve({});
    await flushMicro();
    expect(save).toHaveBeenCalledTimes(2);
    expect(calls[1]).toEqual([12]); // oraliq [11] tashlab ketildi, eng so'nggisi yuborildi
    ds[1].resolve({});
    await flushMicro();
    expect(engine.getSnapshot().answers).toEqual({ 1: [12] });
    expect(engine.getSnapshot().unsaved).toBe(0);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('boshqa savollar parallel ketadi', () => {
    const save = vi.fn(() => new Promise(() => {}));
    const engine = makeEngine(save);
    engine.set(1, [10]);
    engine.set(2, [20]);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('javobni tozalash bo‘sh ro‘yxat yuboradi', async () => {
    const save = vi.fn().mockResolvedValue({});
    const engine = makeEngine(save, { initialSaved: { 1: [10] } });
    engine.set(1, []);
    expect(save).toHaveBeenCalledWith(1, [], expect.anything());
    await flushMicro();
    expect(engine.getSnapshot().answers).toEqual({});
  });

  it('debounce: tez checkbox o‘zgarishlari bitta so‘rovga birlashadi', async () => {
    const save = vi.fn().mockResolvedValue({});
    const engine = makeEngine(save);
    engine.set(1, [10], { debounce: true });
    engine.set(1, [10, 11], { debounce: true });
    engine.set(1, [10, 11, 12], { debounce: true });
    expect(save).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(1, [10, 11, 12], expect.anything());
  });

  it('tarmoq xatosi: backoff bilan qayta urinadi va tiklangach "saved" bo‘ladi', async () => {
    const save = vi.fn().mockRejectedValueOnce(apiError(500)).mockRejectedValueOnce({ isAxiosError: true }).mockResolvedValue({});
    const engine = makeEngine(save);
    engine.set(1, [10]);
    await flushMicro();
    expect(engine.getSnapshot().connectionProblem).toBe(true);
    expect(engine.getSnapshot().statuses[1]).toBe('error');
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(999);
    });
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(save).toHaveBeenCalledTimes(2); // 1 s
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(save).toHaveBeenCalledTimes(3); // + 2 s (ikki barobar)
    expect(engine.getSnapshot().connectionProblem).toBe(false);
    expect(engine.getSnapshot().statuses[1]).toBe('saved');
  });

  it('retryAll (online) kutayotgan qayta urinishni darhol ishga tushiradi', async () => {
    const save = vi.fn().mockRejectedValueOnce({ isAxiosError: true }).mockResolvedValue({});
    const engine = makeEngine(save);
    engine.set(1, [10]);
    await flushMicro();
    expect(save).toHaveBeenCalledTimes(1);
    engine.retryAll();
    await flushMicro();
    expect(save).toHaveBeenCalledTimes(2);
    expect(engine.getSnapshot().statuses[1]).toBe('saved');
  });

  it('doimiy xato (too_many_choices): qayta urinilmaydi, savol holati "error", xabar bor', async () => {
    const save = vi.fn().mockRejectedValue(apiError(400, { detail: 'Bu savol turida faqat 1 ta variant tanlanadi.', code: 'too_many_choices' }));
    const engine = makeEngine(save);
    engine.set(1, [10, 11]);
    await flushMicro();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(engine.getSnapshot().statuses[1]).toBe('error');
    expect(engine.getSnapshot().errors[1]).toContain('faqat 1 ta variant');
    expect(engine.getSnapshot().connectionProblem).toBe(false);
  });

  it.each([
    ['time_expired', 400],
    ['test_not_active', 409],
    ['already_submitted', 400],
  ])('fatal %s: hammasi to‘xtaydi va onFatal chaqiriladi', async (code, status) => {
    const onFatal = vi.fn();
    const save = vi.fn().mockRejectedValue(apiError(status, { detail: 'xabar', code }));
    const engine = makeEngine(save, { onFatal });
    engine.set(1, [10]);
    await flushMicro();
    expect(onFatal).toHaveBeenCalledTimes(1);
    expect(onFatal.mock.calls[0][0]).toMatchObject({ code, message: 'xabar' });
    engine.set(2, [20]); // fatal'dan keyin yangi so'rov ketmaydi
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('boshlang‘ich holat: server saved_answers; mahalliy saqlanmagan javob serverga qayta yuboriladi', async () => {
    const save = vi.fn().mockResolvedValue({});
    const engine = makeEngine(save, { initialSaved: { 1: [10], 2: [20] }, pending: { 2: [21], 3: [30], 1: [] } });
    expect(engine.getSnapshot().answers).toEqual({ 2: [21], 3: [30] });
    await flushMicro();
    expect(save).toHaveBeenCalledWith(2, [21], expect.anything());
    expect(save).toHaveBeenCalledWith(3, [30], expect.anything());
    expect(save).toHaveBeenCalledWith(1, [], expect.anything());
    expect(engine.getSnapshot().unsaved).toBe(0);
  });

  it('flush(): debounce kutayotganini darhol yuboradi va tugashini kutadi', async () => {
    const d = deferred();
    const save = vi.fn(() => d.promise);
    const engine = makeEngine(save);
    engine.set(1, [10], { debounce: true });
    expect(save).not.toHaveBeenCalled();
    let result;
    const p = engine.flush({ timeoutMs: 3000 }).then((v) => {
      result = v;
    });
    expect(save).toHaveBeenCalledTimes(1);
    d.resolve({});
    await act(async () => {
      await p;
    });
    expect(result).toBe(true);
  });

  it('flush(): tarmoq osilib qolsa timeout bilan false qaytaradi (topshirish bloklanmaydi)', async () => {
    const save = vi.fn(() => new Promise(() => {}));
    const engine = makeEngine(save);
    engine.set(1, [10]);
    let result = null;
    const p = engine.flush({ timeoutMs: 3000 }).then((v) => {
      result = v;
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
      await p;
    });
    expect(result).toBe(false);
  });

  it('getSubmitAnswers: barcha javoblar + yuborilmagan "o‘chirish"lar; getPending: faqat saqlanmaganlar', async () => {
    const save = vi.fn(() => new Promise(() => {}));
    const engine = makeEngine(save, { initialSaved: { 1: [10], 2: [20] } });
    engine.set(2, []);
    engine.set(3, [30]);
    expect(engine.getSubmitAnswers()).toEqual(
      expect.arrayContaining([
        { question_id: 1, selected_choices: [10] },
        { question_id: 3, selected_choices: [30] },
        { question_id: 2, selected_choices: [] },
      ]),
    );
    expect(engine.getPending().map((p) => p.question_id).sort()).toEqual([2, 3]);
  });

  it('qiymat serverdagiga qaytsa, uchib turgan so‘rovdan keyin to‘g‘ri qiymat yuboriladi', async () => {
    const ds = [deferred(), deferred()];
    let n = 0;
    const calls = [];
    const save = vi.fn((q, ids) => {
      calls.push(ids);
      return ds[n++].promise;
    });
    const engine = makeEngine(save, { initialSaved: { 1: [10] } });
    engine.set(1, [11]);
    engine.set(1, [10]); // asl qiymatga qaytdi, lekin [11] allaqachon yo'lda
    ds[0].resolve({});
    await flushMicro();
    expect(calls).toEqual([[11], [10]]);
    ds[1].resolve({});
    await flushMicro();
    expect(engine.getSnapshot().unsaved).toBe(0);
  });
});

describe('useAutosave (hook)', () => {
  it('mahalliy nusxa: saqlanmagan javob sessionStorage’ga yoziladi va tasdiqlangach o‘chadi', async () => {
    const d = deferred();
    const saveFn = vi.fn(() => d.promise);
    const { result } = renderHook(() => useAutosave({ attemptId: 5, saveFn, initialSaved: {} }));
    act(() => result.current.setAnswer(1, [10]));
    expect(loadPending(5)).toEqual({ 1: [10] });
    d.resolve({});
    await flushMicro();
    expect(loadPending(5)).toEqual({});
    expect(result.current.answers).toEqual({ 1: [10] });
  });

  it('yangilash (qayta mount): mahalliy nusxadagi saqlanmagan javob tiklanadi va serverga yuboriladi', async () => {
    sessionStorage.setItem('bm:attempt:pending:7', JSON.stringify({ 2: [21] }));
    const saveFn = vi.fn().mockResolvedValue({});
    const { result } = renderHook(() => useAutosave({ attemptId: 7, saveFn, initialSaved: { 1: [10], 2: [20] } }));
    expect(result.current.answers).toEqual({ 1: [10], 2: [21] });
    await flushMicro();
    expect(saveFn).toHaveBeenCalledWith(2, [21], expect.anything());
    expect(loadPending(7)).toEqual({});
  });

  it('offline -> online: "online" hodisasi kutayotgan qayta urinishni darhol ishga tushiradi', async () => {
    const saveFn = vi.fn().mockRejectedValueOnce({ isAxiosError: true }).mockResolvedValue({});
    const { result } = renderHook(() => useAutosave({ attemptId: 8, saveFn, initialSaved: {}, retryDelays: [60000] }));
    act(() => result.current.setAnswer(1, [10]));
    await flushMicro();
    expect(result.current.connectionProblem).toBe(true);
    expect(saveFn).toHaveBeenCalledTimes(1);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(saveFn).toHaveBeenCalledTimes(2);
    expect(result.current.connectionProblem).toBe(false);
    expect(result.current.statuses[1]).toBe('saved');
  });

  it('unmount: so‘rov bekor qilinadi, qayta urinish taymeri tozalanadi', async () => {
    let signal;
    const saveFn = vi.fn((_q, _ids, o) => {
      signal = o.signal;
      return new Promise(() => {});
    });
    const { result, unmount } = renderHook(() => useAutosave({ attemptId: 9, saveFn, initialSaved: {} }));
    act(() => result.current.setAnswer(1, [10]));
    unmount();
    expect(signal.aborted).toBe(true);
  });

  it('fatal xato onFatal orqali uzatiladi', async () => {
    const onFatal = vi.fn();
    const saveFn = vi.fn().mockRejectedValue(apiError(400, { detail: 'Test vaqti tugagan.', code: 'time_expired' }));
    const { result } = renderHook(() => useAutosave({ attemptId: 10, saveFn, initialSaved: {}, onFatal }));
    act(() => result.current.setAnswer(1, [10]));
    await flushMicro();
    expect(onFatal).toHaveBeenCalledWith(expect.objectContaining({ code: 'time_expired' }));
    expect(result.current.fatal).toMatchObject({ code: 'time_expired' });
  });
});

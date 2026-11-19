import { describe, expect, it, vi } from 'vitest';
import { wakeServer } from './wakeServer';

describe('wakeServer', () => {
  it("uzoq (hosting) API uchun origin/healthz ga no-cors so'rov yuboradi", () => {
    const fetchImpl = vi.fn().mockResolvedValue(undefined);
    wakeServer('https://bm-examer-api.onrender.com/api', fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith('https://bm-examer-api.onrender.com/healthz', expect.objectContaining({ mode: 'no-cors', credentials: 'omit' }));
  });

  it.each(['http://localhost:8000/api', 'http://127.0.0.1:8000/api'])('lokal %s uchun hech narsa qilmaydi', (url) => {
    const fetchImpl = vi.fn();
    wakeServer(url, fetchImpl);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('tarmoq xatosi yoki yaroqsiz URL ilovani yiqitmaydi', async () => {
    const failing = vi.fn().mockRejectedValue(new Error('offline'));
    expect(() => wakeServer('https://x.example/api', failing)).not.toThrow();
    await Promise.resolve();
    expect(() => wakeServer('not a url', vi.fn())).not.toThrow();
  });
});

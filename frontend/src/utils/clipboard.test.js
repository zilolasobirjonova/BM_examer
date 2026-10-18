import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './clipboard';

const setClipboard = (value) => Object.defineProperty(navigator, 'clipboard', { value, configurable: true });

afterEach(() => {
  setClipboard(undefined);
  delete document.execCommand;
  vi.restoreAllMocks();
});

describe('copyText', () => {
  it('navigator.clipboard.writeText bilan nusxalaydi', async () => {
    const writeText = vi.fn().mockResolvedValue();
    setClipboard({ writeText });
    expect(await copyText('BM-ABC123')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('BM-ABC123');
  });

  it('clipboard yo‘q -> textarea + execCommand zaxirasi (va textarea olib tashlanadi)', async () => {
    setClipboard(undefined);
    let copied = null;
    document.execCommand = vi.fn(() => {
      copied = document.querySelector('textarea')?.value;
      return true;
    });
    expect(await copyText('BM-XYZ789')).toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(copied).toBe('BM-XYZ789');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('writeText rad etilsa ham zaxira usul ishlaydi', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('NotAllowed')) });
    document.execCommand = vi.fn(() => true);
    expect(await copyText('x')).toBe(true);
    expect(document.execCommand).toHaveBeenCalled();
  });

  it('ikkalasi ham ishlamasa false (execCommand false yoki xato)', async () => {
    setClipboard(undefined);
    document.execCommand = vi.fn(() => false);
    expect(await copyText('x')).toBe(false);
    document.execCommand = vi.fn(() => {
      throw new Error('boom');
    });
    expect(await copyText('x')).toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('fokus avvalgi elementga qaytadi', async () => {
    setClipboard(undefined);
    document.execCommand = vi.fn(() => true);
    const btn = document.createElement('button');
    document.body.appendChild(btn);
    btn.focus();
    await copyText('x');
    expect(document.activeElement).toBe(btn);
    btn.remove();
  });
});

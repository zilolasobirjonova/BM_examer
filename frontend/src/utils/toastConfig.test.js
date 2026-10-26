import { describe, expect, it } from 'vitest';
import { MOBILE_QUERY, TOAST_DURATION, toasterProps } from './toastConfig';

describe('toasterProps', () => {
  it("desktop: yuqori-o'ng, Navbar tagida", () => {
    const p = toasterProps({ isMobile: false });
    expect(p.position).toBe('top-right');
    expect(p.containerStyle.top).toContain('--navbar-h');
  });
  it('mobil: yuqori-markaz, yon chekkalar 16px', () => {
    const p = toasterProps({ isMobile: true });
    expect(p.position).toBe('top-center');
    expect(p.containerStyle).toMatchObject({ left: 16, right: 16 });
    expect(MOBILE_QUERY).toBe('(max-width: 640px)');
  });
  it('davomiylik: xato eng uzun', () => {
    const o = toasterProps({ isMobile: false }).toastOptions;
    expect(o.success.duration).toBe(TOAST_DURATION.success);
    expect(o.error.duration).toBe(TOAST_DURATION.error);
    expect(TOAST_DURATION.error).toBeGreaterThan(TOAST_DURATION.success);
  });
  it('aria: oddiy/muvaffaqiyat polite status, xato assertive alert', () => {
    const o = toasterProps({ isMobile: false }).toastOptions;
    expect(o.ariaProps).toEqual({ role: 'status', 'aria-live': 'polite' });
    expect(o.success.ariaProps).toEqual({ role: 'status', 'aria-live': 'polite' });
    expect(o.error.ariaProps).toEqual({ role: 'alert', 'aria-live': 'assertive' });
  });
  it("ranglar CSS tokenlardan (rang sxemasi x rejim avtomatik), qattiq rang yo'q", () => {
    const style = toasterProps({ isMobile: false }).toastOptions.style;
    expect(style.background).toBe('var(--surface-solid)');
    expect(style.color).toBe('var(--text)');
    expect(style.border).toContain('var(--border');
    expect(JSON.stringify(style)).not.toMatch(/#[0-9a-f]{3,6}|rgba?\(/i);
  });
});

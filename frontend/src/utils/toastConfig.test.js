import { describe, expect, it } from 'vitest';
import { MOBILE_QUERY, TOAST_DURATION, toasterProps } from './toastConfig';

describe('toasterProps', () => {
  it("desktop: yuqori-o'ng, Navbar tagida", () => {
    const p = toasterProps({ isDark: true, isMobile: false });
    expect(p.position).toBe('top-right');
    expect(p.containerStyle.top).toContain('--navbar-h');
  });
  it('mobil: yuqori-markaz, yon chekkalar 16px', () => {
    const p = toasterProps({ isDark: false, isMobile: true });
    expect(p.position).toBe('top-center');
    expect(p.containerStyle).toMatchObject({ left: 16, right: 16 });
    expect(MOBILE_QUERY).toBe('(max-width: 640px)');
  });
  it('davomiylik: xato eng uzun', () => {
    const o = toasterProps({ isDark: true, isMobile: false }).toastOptions;
    expect(o.success.duration).toBe(TOAST_DURATION.success);
    expect(o.error.duration).toBe(TOAST_DURATION.error);
    expect(TOAST_DURATION.error).toBeGreaterThan(TOAST_DURATION.success);
  });
  it('aria: oddiy/muvaffaqiyat polite status, xato assertive alert', () => {
    const o = toasterProps({ isDark: true, isMobile: false }).toastOptions;
    expect(o.ariaProps).toEqual({ role: 'status', 'aria-live': 'polite' });
    expect(o.success.ariaProps).toEqual({ role: 'status', 'aria-live': 'polite' });
    expect(o.error.ariaProps).toEqual({ role: 'alert', 'aria-live': 'assertive' });
  });
  it('tema ranglari', () => {
    expect(toasterProps({ isDark: true, isMobile: false }).toastOptions.style.background).toBe('#1b2140');
    expect(toasterProps({ isDark: false, isMobile: false }).toastOptions.style.background).toBe('#ffffff');
  });
});

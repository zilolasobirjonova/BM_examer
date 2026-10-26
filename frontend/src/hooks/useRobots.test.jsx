import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import useRobots, { ROBOTS_INDEX, ROBOTS_NOINDEX, robotsFor } from './useRobots';

const meta = () => document.head.querySelector('meta[name="robots"]');

afterEach(() => {
  document.head.querySelectorAll('meta[name="robots"]').forEach((m) => m.remove());
});

describe('robotsFor', () => {
  it.each(['/', '/login', '/register', '/login/', '/register//', '/about', '/guide', '/verify', '/verify/'])('%s -> index,follow', (p) => {
    expect(robotsFor(p)).toBe(ROBOTS_INDEX);
    expect(ROBOTS_INDEX).toBe('index,follow');
  });
  it.each(['/verify/ABCDE23456', '/student', '/student/take/5', '/teacher/tests/new', '/admin/users', '/profile', '/notifications', '/nonexistent', '/login/x', '/loginx', '/register/extra'])(
    '%s -> noindex,nofollow',
    (p) => {
      expect(robotsFor(p)).toBe(ROBOTS_NOINDEX);
      expect(ROBOTS_NOINDEX).toBe('noindex,nofollow');
    },
  );
});

function Probe() {
  useRobots();
  const navigate = useNavigate();
  return (
    <>
      {['/student', '/register', '/admin/users?page=2'].map((p) => (
        <button key={p} type="button" onClick={() => navigate(p)}>
          {p}
        </button>
      ))}
    </>
  );
}
const go = (p) => fireEvent.click(screen.getByText(p));

describe('useRobots', () => {
  it('meta teg yaratadi va marshrut almashganda yangilaydi (dublikat yaratmaydi)', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Probe />
      </MemoryRouter>,
    );
    expect(document.head.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
    expect(meta()).toHaveAttribute('content', 'index,follow');
    go('/student');
    expect(meta()).toHaveAttribute('content', 'noindex,nofollow');
    go('/register');
    expect(meta()).toHaveAttribute('content', 'index,follow');
    go('/admin/users?page=2');
    expect(meta()).toHaveAttribute('content', 'noindex,nofollow');
    expect(document.head.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
  });

  it('mavjud meta tegidan foydalanadi', () => {
    const existing = document.createElement('meta');
    existing.setAttribute('name', 'robots');
    existing.setAttribute('content', 'all');
    document.head.appendChild(existing);
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <Probe />
      </MemoryRouter>,
    );
    expect(document.head.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
    expect(existing).toHaveAttribute('content', 'noindex,nofollow');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Avatar from './Avatar';
import Badge from './Badge';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import PageHeader from './PageHeader';
import Skeleton from './Skeleton';
import StatCard from './StatCard';

describe('Badge', () => {
  it('matnni va variant klassini chiqaradi', () => {
    render(<Badge variant="success">Faol</Badge>);
    const el = screen.getByText('Faol');
    expect(el).toHaveClass('ui-badge', 'ui-badge--success');
  });
});

describe('StatCard', () => {
  it('yorliq, qiymat va izohni ko‘rsatadi', () => {
    render(<StatCard label="Jami" value={42} hint="so'nggi 30 kun" />);
    expect(screen.getByText('Jami')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText("so'nggi 30 kun")).toBeInTheDocument();
  });

  it('qiymat 0 bo‘lsa "0" chiqadi, undefined bo‘lsa "—"', () => {
    const { rerender } = render(<StatCard label="A" value={0} />);
    expect(screen.getByText('0')).toBeInTheDocument();
    rerender(<StatCard label="A" />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('loading bo‘lsa qiymat o‘rniga skeleton (aria-hidden) chiqadi', () => {
    const { container } = render(<StatCard label="Jami" value={42} loading />);
    expect(screen.queryByText('42')).not.toBeInTheDocument();
    expect(container.querySelector('.skeleton')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Skeleton', () => {
  it('o‘lcham beriladi va dekorativ', () => {
    const { container } = render(<Skeleton width={50} height={10} />);
    const el = container.querySelector('.skeleton');
    expect(el).toHaveStyle({ width: '50px', height: '10px' });
    expect(el).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('PageHeader', () => {
  it('h1, izoh, amallar va orqaga havola', () => {
    render(
      <MemoryRouter>
        <PageHeader title="Sarlavha" description="Izoh" actions={<button type="button">Amal</button>} back={{ to: '/orqaga', label: 'Orqaga' }} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Sarlavha' })).toBeInTheDocument();
    expect(screen.getByText('Izoh')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Amal' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /orqaga/i })).toHaveAttribute('href', '/orqaga');
  });
});

describe('EmptyState', () => {
  it('sarlavha, tavsif va amal; sarlavha heading emas', () => {
    render(<EmptyState title="Bo'sh" description="Hech narsa yo'q" action={<button type="button">{"Qo'shish"}</button>} />);
    expect(screen.getByText("Bo'sh")).toBeInTheDocument();
    expect(screen.getByText("Hech narsa yo'q")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Qo'shish" })).toBeInTheDocument();
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('ErrorState', () => {
  it('role=alert, xabar va "Qayta urinish" tugmasi onRetry ni chaqiradi', async () => {
    const onRetry = vi.fn();
    render(<ErrorState message="Server ishlamayapti" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Server ishlamayapti');
    await userEvent.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('onRetry bo‘lmasa tugma chiqmaydi', () => {
    render(<ErrorState message="x" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Avatar', () => {
  it('rasm bo‘lmasa ism bosh harfi', () => {
    render(<Avatar user={{ username: 'bob', first_name: 'Ali', last_name: 'Valiyev' }} />);
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('rasm bo‘lsa <img alt="">, yuklanmasa bosh harfga qaytadi', () => {
    const { container } = render(<Avatar user={{ username: 'bob', avatar: 'http://x/a.png' }} />);
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('src', 'http://x/a.png');
    expect(img).toHaveAttribute('alt', '');
    fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('B')).toBeInTheDocument();
  });
});

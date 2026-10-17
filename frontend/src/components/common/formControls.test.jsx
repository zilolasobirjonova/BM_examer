import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Checkbox from './Checkbox';
import Select from './Select';
import Textarea from './Textarea';

const OPTIONS = [
  { value: '', label: 'Barchasi' },
  { value: 'a', label: 'A variant' },
];

describe('Select', () => {
  it('label bilan bog‘langan va onChange qiymatning o‘zini beradi', async () => {
    const onChange = vi.fn();
    render(<Select label="Rol" value="" onChange={onChange} options={OPTIONS} />);
    await userEvent.selectOptions(screen.getByLabelText('Rol'), 'a');
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('hideLabel: yorliq ekran o‘quvchiga ochiq (sr-only)', () => {
    render(<Select label="Rol" hideLabel value="" onChange={() => {}} options={OPTIONS} />);
    expect(screen.getByLabelText('Rol')).toBeInTheDocument();
    expect(screen.getByText('Rol')).toHaveClass('sr-only');
  });

  it('xato aria-invalid va aria-describedby bilan', () => {
    render(<Select label="Rol" value="" onChange={() => {}} options={OPTIONS} error="Majburiy" />);
    const el = screen.getByLabelText('Rol');
    expect(el).toHaveAttribute('aria-invalid', 'true');
    expect(el).toHaveAccessibleDescription('Majburiy');
  });

  it('disabled', () => {
    render(<Select label="Rol" value="" onChange={() => {}} options={OPTIONS} disabled />);
    expect(screen.getByLabelText('Rol')).toBeDisabled();
  });
});

describe('Textarea', () => {
  it('label, hint va xato', () => {
    const { rerender } = render(<Textarea label="Tavsif" hint="Ixtiyoriy" />);
    expect(screen.getByLabelText('Tavsif')).toHaveAccessibleDescription('Ixtiyoriy');
    rerender(<Textarea label="Tavsif" error="Juda uzun" />);
    expect(screen.getByLabelText('Tavsif')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Juda uzun');
  });
});

describe('Checkbox', () => {
  it('label bosilganda o‘zgaradi, hint tavsif sifatida', async () => {
    const onChange = vi.fn();
    render(<Checkbox label="Faol" hint="Tizimga kira oladi" checked={false} onChange={onChange} />);
    const box = screen.getByRole('checkbox', { name: 'Faol' });
    expect(box).toHaveAccessibleDescription('Tizimga kira oladi');
    await userEvent.click(screen.getByText('Faol'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('disabled bo‘lsa o‘zgarmaydi', async () => {
    const onChange = vi.fn();
    render(<Checkbox label="Faol" checked onChange={onChange} disabled />);
    await userEvent.click(screen.getByRole('checkbox'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

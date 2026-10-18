import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import { CopyButton, FileInput, NumberInput, RadioGroup, Switch, Tabs } from './index';
import * as clipboard from '../../utils/clipboard';
import { axeViolations, formatViolations } from '../../test/axe';

const noViolations = async (container) => {
  const v = await axeViolations(container);
  expect(v, formatViolations(v)).toEqual([]);
};

describe('Tabs', () => {
  function Demo({ initial = 'a' }) {
    const [value, setValue] = useState(initial);
    return (
      <Tabs
        label="Bo'limlar"
        value={value}
        onChange={setValue}
        tabs={[
          { id: 'a', label: 'Birinchi', count: 3, content: <p>Panel A</p> },
          { id: 'b', label: 'Ikkinchi', content: <input aria-label="ichki maydon" /> },
          { id: 'c', label: 'Uchinchi', content: <p>Panel C</p> },
        ]}
      />
    );
  }

  it('role=tablist/tab/tabpanel, aria-selected, aria-controls <-> aria-labelledby, faqat faol panel ko‘rinadi', () => {
    render(<Demo />);
    const list = screen.getByRole('tablist', { name: "Bo'limlar" });
    const tabs = screen.getAllByRole('tab');
    expect(list).toContainElement(tabs[0]);
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    const panel = screen.getByRole('tabpanel', { name: /Birinchi/ });
    expect(tabs[0].getAttribute('aria-controls')).toBe(panel.id);
    expect(panel).toHaveTextContent('Panel A');
    expect(screen.queryByText('Panel C')).not.toBeVisible();
  });

  it('strelkalar: o‘ng/chap (aylanadi), Home/End — fokus va tanlov birga ko‘chadi', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    const [a, b, c] = screen.getAllByRole('tab');
    a.focus();
    await user.keyboard('{ArrowRight}');
    expect(b).toHaveFocus();
    expect(b).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}');
    expect(c).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(a).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(c).toHaveFocus();
    await user.keyboard('{Home}');
    expect(a).toHaveFocus();
    expect(a).toHaveAttribute('aria-selected', 'true');
  });

  it('bosish bilan almashadi; panellar DOM’da qoladi (forma holati yo‘qolmaydi)', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('tab', { name: /Ikkinchi/ }));
    const input = screen.getByLabelText('ichki maydon');
    await user.type(input, 'matn');
    await user.click(screen.getByRole('tab', { name: /Birinchi/ }));
    expect(screen.getByLabelText('ichki maydon', { selector: 'input' })).toHaveValue('matn');
    expect(screen.getByRole('tab', { name: /Birinchi/ })).toHaveTextContent('3');
  });

  it('axe', async () => {
    const { container } = render(<Demo />);
    await noViolations(container);
  });
});

describe('Switch', () => {
  it('role=switch, Space/click bilan almashadi, hint bog‘langan, disabled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<Switch label="Aralashtirish" hint="Izoh matni" checked={false} onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Aralashtirish' });
    expect(sw).not.toBeChecked();
    expect(sw).toHaveAccessibleDescription('Izoh matni');
    await user.click(sw);
    expect(onChange).toHaveBeenLastCalledWith(true);
    sw.focus();
    await user.keyboard(' ');
    expect(onChange).toHaveBeenCalledTimes(2);
    rerender(<Switch label="Aralashtirish" checked onChange={onChange} disabled />);
    expect(screen.getByRole('switch')).toBeChecked();
    expect(screen.getByRole('switch')).toBeDisabled();
  });

  it('axe', async () => {
    const { container } = render(<Switch label="Aralashtirish" hint="Izoh" checked onChange={() => {}} />);
    await noViolations(container);
  });
});

describe('RadioGroup', () => {
  const options = [
    { value: 'a', label: 'Birinchi', description: 'Birinchi tavsifi' },
    { value: 'b', label: 'Ikkinchi' },
    { value: 'c', label: 'Uchinchi', disabled: true },
  ];

  it('fieldset/legend, tavsif aria-describedby, tanlash va strelkalar', async () => {
    const user = userEvent.setup();
    function Demo() {
      const [v, setV] = useState('a');
      return <RadioGroup legend="Variantlar" value={v} onChange={setV} options={options} hint="Maslahat" />;
    }
    render(<Demo />);
    expect(screen.getByRole('group', { name: 'Variantlar' })).toBeInTheDocument();
    const a = screen.getByRole('radio', { name: /Birinchi/ });
    expect(a).toHaveAccessibleDescription('Birinchi tavsifi');
    expect(a).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Uchinchi' })).toBeDisabled();
    a.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'Ikkinchi' })).toBeChecked();
    await user.click(a);
    expect(a).toBeChecked();
  });

  it('xato role=alert va guruhga bog‘lanadi; hint yashirinadi', () => {
    render(<RadioGroup legend="L" value="a" onChange={() => {}} options={options} error="Noto'g'ri tanlov" hint="Maslahat" />);
    expect(screen.getByRole('alert')).toHaveTextContent("Noto'g'ri tanlov");
    expect(screen.queryByText('Maslahat')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'L' })).toHaveAccessibleDescription("Noto'g'ri tanlov");
  });

  it('disabled guruh — barcha radio o‘chiq', () => {
    render(<RadioGroup legend="L" value="a" onChange={() => {}} options={options} disabled />);
    screen.getAllByRole('radio').forEach((r) => expect(r).toBeDisabled());
  });

  it('axe', async () => {
    const { container } = render(<RadioGroup legend="Variantlar" value="a" onChange={() => {}} options={options} layout="inline" />);
    await noViolations(container);
  });
});

describe('NumberInput', () => {
  it('faqat raqamlarni qoldiradi va maxDigits bilan cheklaydi', async () => {
    const user = userEvent.setup();
    function Demo() {
      const [v, setV] = useState('');
      return <NumberInput label="Ball" value={v} onChange={setV} maxDigits={3} hint="1-100" />;
    }
    render(<Demo />);
    const input = screen.getByLabelText('Ball');
    await user.type(input, 'a1-2e.3456');
    expect(input).toHaveValue('123');
    expect(input).toHaveAttribute('inputmode', 'numeric');
    expect(input).toHaveAccessibleDescription('1-100');
  });
});

describe('FileInput', () => {
  it('fayl tanlaydi, tozalash tugmasi, xato role=alert', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    function Demo() {
      const [file, setFile] = useState(null);
      return (
        <FileInput
          label="Rasm"
          accept="image/png"
          value={file}
          onChange={(f) => {
            onChange(f);
            setFile(f);
          }}
          hint="PNG"
          error={file ? "Xato bor" : ''}
        />
      );
    }
    render(<Demo />);
    const input = screen.getByLabelText('Rasm');
    expect(input).toHaveAttribute('accept', 'image/png');
    expect(screen.queryByRole('button', { name: /bekor/i })).not.toBeInTheDocument();
    const f = new File(['x'], 'a.png', { type: 'image/png' });
    await user.upload(input, f);
    expect(onChange).toHaveBeenLastCalledWith(f);
    expect(screen.getByRole('alert')).toHaveTextContent('Xato bor');
    await user.click(screen.getByRole('button', { name: /bekor/i }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(input.files).toHaveLength(0);
    expect(input).toHaveFocus();
  });

  it('axe', async () => {
    const { container } = render(<FileInput label="Fayl" value={null} onChange={() => {}} hint="Izoh" />);
    await noViolations(container);
  });
});

describe('CopyButton', () => {
  beforeEach(() => vi.spyOn(clipboard, 'copyText'));
  afterEach(() => vi.restoreAllMocks());

  it('muvaffaqiyat: yorliq "Nusxalandi", aria-live matni va toast; keyin tiklanadi', async () => {
    clipboard.copyText.mockResolvedValue(true);
    const user = userEvent.setup();
    render(
      <>
        <CopyButton text="BM-ABC123" successMessage="Test kodi nusxalandi" />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Nusxalash' }));
    expect(clipboard.copyText).toHaveBeenCalledWith('BM-ABC123');
    expect(await screen.findByRole('button', { name: 'Nusxalandi' })).toBeInTheDocument();
    expect(screen.getAllByRole('status').some((el) => el.textContent === 'Nusxalandi')).toBe(true);
    expect(await screen.findByText('Test kodi nusxalandi')).toBeInTheDocument();
  });

  it('xato: toast.error va yorliq o‘zgarmaydi', async () => {
    clipboard.copyText.mockResolvedValue(false);
    const user = userEvent.setup();
    render(
      <>
        <CopyButton text="x" failMessage="Qo'lda nusxalang" />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Nusxalash' }));
    expect(await screen.findByText("Qo'lda nusxalang")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nusxalash' })).toBeInTheDocument();
  });

  it('ariaLabel / iconOnly', async () => {
    render(<CopyButton text="x" iconOnly ariaLabel="Kodni nusxalash: BM-1" />);
    expect(screen.getByRole('button', { name: 'Kodni nusxalash: BM-1' })).toBeInTheDocument();
    await waitFor(() => expect(clipboard.copyText).not.toHaveBeenCalled());
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Profile from './Profile';
import client from '../api/client';
import tokenStorage from '../api/tokenStorage';
import { makeAdapter } from '../test/fakeAdapter';
import { makeUser } from '../test/renderApp';
import { renderPage } from '../test/renderPage';
import { axeViolations, formatViolations } from '../test/axe';

// Bosqich 15: Profil "Ko'rinish" kartasi — "Rejim" (Avto/Yorug'/Qorong'i) va "Rang sxemasi" (3 variant) mustaqil guruhlari.
const USER = makeUser('student', { id: 9, username: 'stu', first_name: 'Ali', last_name: 'Valiyev', email: 'a@x.uz', phone: '+998901234567' });

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-scheme');
  tokenStorage.clear();
  tokenStorage.setTokens({ access: 'A', refresh: 'R' });
  client.defaults.adapter = makeAdapter(() => ({ status: 200, data: {} })).adapter;
});

async function openCard() {
  renderPage(<Profile />, { user: USER });
  const heading = await screen.findByRole('heading', { name: /ko'rinish/i });
  return heading.closest('section');
}

describe("Profil: 'Ko'rinish' kartasi — rang sxemasi tanlagichi", () => {
  it("ikkita radiogroup: 'Rejim' (3) va 'Rang sxemasi' (3, matn nomlari bilan); standart = Ko'k-oltin", async () => {
    const card = await openCard();
    const groups = within(card).getAllByRole('radiogroup');
    expect(groups).toHaveLength(3); // Bosqich 16a: + 'Til' (interfeys tili)
    expect(within(card).getByRole('radiogroup', { name: 'Til' })).toBeInTheDocument();
    expect(within(card).getByRole('radiogroup', { name: 'Rejim' })).toBeInTheDocument();
    const schemes = within(card).getByRole('radiogroup', { name: 'Rang sxemasi' });
    const radios = within(schemes).getAllByRole('radio');
    expect(radios.map((r) => r.value)).toEqual(['blue', 'emerald', 'rose']);
    expect(within(schemes).getByRole('radio', { name: "Ko'k-oltin" })).toBeChecked();
    expect(within(schemes).getByRole('radio', { name: 'Zumrad' })).not.toBeChecked();
    expect(within(schemes).getByRole('radio', { name: 'Pushti gul' })).not.toBeChecked();
    expect(document.documentElement).toHaveAttribute('data-scheme', 'blue');
  });

  it("tanlash <html data-scheme> va localStorage (bm_scheme) ga yoziladi; rejim guruhi tegilmaydi", async () => {
    const user = userEvent.setup();
    const card = await openCard();
    const modeGroup = within(card).getByRole('radiogroup', { name: 'Rejim' });
    expect(within(modeGroup).getByRole('radio', { name: "Qorong'i" })).toBeChecked();
    await user.click(within(card).getByRole('radio', { name: 'Pushti gul' }));
    expect(document.documentElement).toHaveAttribute('data-scheme', 'rose');
    expect(localStorage.getItem('bm_scheme')).toBe('rose');
    expect(localStorage.getItem('bm_theme')).toBeNull();
    expect(within(modeGroup).getByRole('radio', { name: "Qorong'i" })).toBeChecked();
  });

  it("klaviatura: Tab bilan guruhga kirib, strelka bilan sxema almashadi", async () => {
    const user = userEvent.setup();
    const card = await openCard();
    within(card).getByRole('radio', { name: "Ko'k-oltin" }).focus();
    await user.keyboard('{ArrowDown}');
    expect(within(card).getByRole('radio', { name: 'Zumrad' })).toBeChecked();
    expect(document.documentElement).toHaveAttribute('data-scheme', 'emerald');
    await user.keyboard('{ArrowUp}');
    expect(within(card).getByRole('radio', { name: "Ko'k-oltin" })).toBeChecked();
  });

  it('axe: kartada buzilish yo\'q', async () => {
    const card = await openCard();
    const violations = await axeViolations(card);
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});

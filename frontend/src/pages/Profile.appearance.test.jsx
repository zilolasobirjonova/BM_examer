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

// Bosqich 15: Profil "Ko'rinish" kartasi — "Til" va "Rejim" (Avto/Yorug'/Qorong'i) guruhlari.
const USER = makeUser('student', { id: 9, username: 'stu', first_name: 'Ali', last_name: 'Valiyev', email: 'a@x.uz', phone: '+998901234567' });

beforeEach(() => {
  localStorage.clear();
  tokenStorage.clear();
  tokenStorage.setTokens({ access: 'A', refresh: 'R' });
  client.defaults.adapter = makeAdapter(() => ({ status: 200, data: {} })).adapter;
});

async function openCard() {
  renderPage(<Profile />, { user: USER });
  const heading = await screen.findByRole('heading', { name: /ko'rinish/i });
  return heading.closest('section');
}

describe("Profil: 'Ko'rinish' kartasi", () => {
  it("ikkita radiogroup: 'Til' va 'Rejim' (3); rang sxemasi tanlovi yo'q", async () => {
    const card = await openCard();
    const groups = within(card).getAllByRole('radiogroup');
    expect(groups).toHaveLength(2);
    expect(within(card).getByRole('radiogroup', { name: 'Til' })).toBeInTheDocument();
    const modeGroup = within(card).getByRole('radiogroup', { name: 'Rejim' });
    expect(within(modeGroup).getAllByRole('radio').map((r) => r.value)).toEqual(['auto', 'light', 'dark']);
    expect(within(card).queryByRole('radiogroup', { name: 'Rang sxemasi' })).not.toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute('data-scheme');
  });

  it("rejim tanlash localStorage (bm_theme) ga yoziladi, bm_scheme yozilmaydi", async () => {
    const user = userEvent.setup();
    const card = await openCard();
    const modeGroup = within(card).getByRole('radiogroup', { name: 'Rejim' });
    expect(within(modeGroup).getByRole('radio', { name: "Qorong'i" })).toBeChecked();
    await user.click(within(modeGroup).getByRole('radio', { name: "Yorug'" }));
    expect(localStorage.getItem('bm_theme')).toBe('light');
    expect(localStorage.getItem('bm_scheme')).toBeNull();
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });

  it("klaviatura: strelka bilan rejim almashadi", async () => {
    const user = userEvent.setup();
    const card = await openCard();
    const modeGroup = within(card).getByRole('radiogroup', { name: 'Rejim' });
    within(modeGroup).getByRole('radio', { name: "Qorong'i" }).focus();
    await user.keyboard('{ArrowUp}');
    expect(within(modeGroup).getByRole('radio', { name: "Yorug'" })).toBeChecked();
  });

  it('axe: kartada buzilish yo\'q', async () => {
    const card = await openCard();
    const violations = await axeViolations(card);
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});

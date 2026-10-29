import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import Landing from './Landing';
import { translate } from '../../i18n/core';
import About from './About';
import Guide from './Guide';
import Privacy from './Privacy';
import Terms from './Terms';
import PublicLayout from '../../components/public/PublicLayout';
import ContactBlock from '../../components/public/ContactBlock';
import Footer from '../../components/layout/Footer';
import { renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';
import { APP_NAME } from '../../utils/brand';

const LANDING_TITLE = translate('public.landing.title');
const LANDING_DESCRIPTION = translate('public.landing.description', { app: APP_NAME });

const renderPublic = (ui, { user = null, route = '/' } = {}) =>
  renderPage(
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="*" element={ui} />
      </Route>
    </Routes>,
    { user, route },
  );

const meta = () => document.head.querySelector('meta[name="description"]');

beforeEach(() => {
  document.head.querySelectorAll('meta[name="description"]').forEach((m) => m.remove());
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Landing', () => {
  it('mehmon ko\'radi: sayt nomi (h1), va\'da, "Kirish" va "Ro\'yxatdan o\'tish" tugmalari /login va /register ga', async () => {
    renderPublic(<Landing />);
    expect(await screen.findByRole('heading', { level: 1, name: APP_NAME })).toBeInTheDocument();
    const hero = screen.getByRole('region', { name: APP_NAME });
    expect(within(hero).getByText(LANDING_TITLE)).toBeInTheDocument();
    expect(within(hero).getByRole('link', { name: 'Kirish' })).toHaveAttribute('href', '/login');
    expect(within(hero).getByRole('link', { name: "Ro'yxatdan o'tish" })).toHaveAttribute('href', '/register');
    expect(within(hero).getByRole('link', { name: 'Sertifikatni tekshirish' })).toHaveAttribute('href', '/verify');
  });

  it('"Nimalar bor" 4 karta, "Qanday ishlaydi" 3 qadam (tartiblangan ro\'yxat), "Imtihon qoidalari"', () => {
    renderPublic(<Landing />);
    const features = screen.getByRole('region', { name: 'Nimalar bor' });
    expect(within(features).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Matematika olimpiadalari',
      'Ingliz va rus tili',
      'Avtomatik natija va sertifikat',
      "O'qituvchilar uchun",
    ]);
    expect(features).toHaveTextContent('1–11-sinf');
    expect(features).toHaveTextContent('A1 dan C1 gacha');
    const how = screen.getByRole('region', { name: 'Qanday ishlaydi' });
    expect(within(how).getAllByRole('listitem')).toHaveLength(3);
    const rules = screen.getByRole('region', { name: 'Imtihon qoidalari' });
    expect(rules).toHaveTextContent('ikkinchi marta chiqilsa');
    expect(rules).toHaveTextContent("to'liq ekran");
    expect(rules).toHaveTextContent('bitta urinish');
  });

  it('SEO: sarlavha va meta description o\'rnatiladi, unmount\'da tiklanadi', () => {
    const before = document.title;
    const { unmount } = renderPublic(<Landing />);
    expect(document.title).toBe(`${LANDING_TITLE} | ${APP_NAME}`);
    expect(meta()).toHaveAttribute('content', LANDING_DESCRIPTION);
    unmount();
    expect(document.title).toBe(before);
    expect(meta()).toBeNull();
  });

  it('aloqa env yo\'q bo\'lsa "Aloqa" bloki yashirin (soxta kontakt yo\'q)', () => {
    vi.stubEnv('VITE_CONTACT_TELEGRAM', '');
    vi.stubEnv('VITE_CONTACT_EMAIL', '');
    vi.stubEnv('VITE_CONTACT_PHONE', '');
    renderPublic(<Landing />);
    expect(screen.queryByRole('heading', { name: 'Aloqa' })).toBeNull();
    expect(document.querySelector('a[href^="mailto:"], a[href^="tel:"], a[href*="t.me"]')).toBeNull();
  });

  it('aloqa env berilsa ko\'rinadi (Telegram yangi oynada noopener bilan)', () => {
    vi.stubEnv('VITE_CONTACT_TELEGRAM', '@bm_examer');
    vi.stubEnv('VITE_CONTACT_EMAIL', 'info@example.uz');
    vi.stubEnv('VITE_CONTACT_PHONE', '+998 90 123 45 67');
    renderPublic(<Landing />);
    const contact = screen.getByRole('region', { name: 'Aloqa' });
    const tg = within(contact).getByRole('link', { name: /@bm_examer/ });
    expect(tg).toHaveTextContent('Telegram');
    expect(tg).toHaveAttribute('href', 'https://t.me/bm_examer');
    expect(tg).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(contact).getByRole('link', { name: /info@example.uz/ })).toHaveAttribute('href', 'mailto:info@example.uz');
    expect(within(contact).getByRole('link', { name: /\+998 90 123 45 67/ })).toHaveAttribute('href', 'tel:+998901234567');
  });

  it('a11y (axe)', async () => {
    const { container } = renderPublic(<Landing />);
    const v = await axeViolations(container, { region: true });
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('ContactBlock', () => {
  it('faqat berilgan kanallar chiqadi', () => {
    const { container } = renderPage(<ContactBlock contacts={{ telegram: null, email: { label: 'a@b.uz', href: 'mailto:a@b.uz' }, phone: null, any: true }} />);
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(container).toHaveTextContent('a@b.uz');
  });
  it('any=false -> hech narsa', () => {
    const { container } = renderPage(<ContactBlock contacts={{ telegram: null, email: null, phone: null, any: false }} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('PublicLayout', () => {
  it('mehmon: sarlavhada Kirish / Ro\'yxatdan o\'tish; havolalar: Biz haqimizda, Yo\'riqnoma, Sertifikatni tekshirish; Footer havolalari', () => {
    renderPublic(<About />, { route: '/about' });
    const header = document.querySelector('header.pub-header');
    expect(within(header).getByRole('link', { name: 'Kirish' })).toHaveAttribute('href', '/login');
    expect(within(header).getByRole('link', { name: "Ro'yxatdan o'tish" })).toHaveAttribute('href', '/register');
    const nav = screen.getByRole('navigation', { name: 'Ommaviy sahifalar' });
    expect(within(nav).getByRole('link', { name: 'Biz haqimizda' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: "Yo'riqnoma" })).toHaveAttribute('href', '/guide');
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: 'Sertifikatni tekshirish' })).toHaveAttribute('href', '/verify');
  });

  it('kirgan foydalanuvchi: "Panelga o\'tish" (rolga mos), Kirish yo\'q', () => {
    renderPublic(<About />, { user: makeUser('teacher'), route: '/about' });
    const header = document.querySelector('header.pub-header');
    expect(within(header).getByRole('link', { name: "Panelga o'tish" })).toHaveAttribute('href', '/teacher');
    expect(within(header).queryByRole('link', { name: 'Kirish' })).toBeNull();
  });
});

describe('Footer', () => {
  it('ommaviy havolalar (Biz haqimizda, Yo\'riqnoma, Sertifikatni tekshirish)', () => {
    renderPage(<Footer />);
    const nav = screen.getByRole('list', { name: 'Foydali havolalar' });
    expect(within(nav).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/about', '/guide', '/verify', '/privacy', '/terms']);
  });
});

describe('About', () => {
  it('maqsad, kimlar uchun, qanday ishlaydi; raqamli statistika YO\'Q', () => {
    const { container } = renderPublic(<About />, { route: '/about' });
    expect(screen.getByRole('heading', { level: 1, name: 'Biz haqimizda' })).toBeInTheDocument();
    for (const name of ['Maqsadimiz', 'Kimlar uchun', 'Qanday ishlaydi']) expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    // "1–11-sinf" va "BM-XXXXXX" dan boshqa o'ylab topilgan raqam/foiz bo'lmasin
    const text = container.querySelector('article').textContent.replace(/1–11-sinf|BM-XXXXXX/g, '');
    expect(text).not.toMatch(/\d/);
    expect(document.title).toMatch(/^Biz haqimizda \| /);
  });
  it('a11y (axe)', async () => {
    const { container } = renderPublic(<About />, { route: '/about' });
    const v = await axeViolations(container, { region: true });
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('Guide', () => {
  it('uchta rol, imtihon qoidalari, texnik talablar; mundarija havolalari', () => {
    renderPublic(<Guide />, { route: '/guide' });
    expect(screen.getByRole('heading', { level: 1, name: "Yo'riqnoma" })).toBeInTheDocument();
    for (const name of ["O'quvchi uchun", "O'qituvchi uchun", 'Administrator uchun', 'Imtihon qoidalari', 'Texnik talablar']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    const toc = screen.getByRole('navigation', { name: "Yo'riqnoma bo'limlari" });
    expect(within(toc).getAllByRole('link')).toHaveLength(5);
    expect(within(toc).getByRole('link', { name: 'Texnik talablar' })).toHaveAttribute('href', '#guide-tech');
    expect(document.getElementById('guide-tech')).not.toBeNull();
    expect(screen.getByRole('region', { name: 'Texnik talablar' })).toHaveTextContent('Safari 16.4');
    expect(meta()).toHaveAttribute('content', expect.stringContaining("yo'riqnomasi"));
  });
  it('a11y (axe)', async () => {
    const { container } = renderPublic(<Guide />, { route: '/guide' });
    const v = await axeViolations(container, { region: true });
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('Maxfiylik siyosati va Foydalanish shartlari', () => {
  it.each([
    ['Maxfiylik siyosati', Privacy, '/privacy'],
    ['Foydalanish shartlari', Terms, '/terms'],
  ])('%s: h1, 6 ta bolim, sarlavha', (title, Page, route) => {
    renderPublic(<Page />, { route });
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(6);
    expect(document.title).toMatch(new RegExp('^' + title));
  });
  it.each([
    ['Privacy', Privacy],
    ['Terms', Terms],
  ])('%s: a11y (axe)', async (_n, Page) => {
    const { container } = renderPublic(<Page />);
    const v = await axeViolations(container, { region: true });
    expect(v, formatViolations(v)).toEqual([]);
  });
});

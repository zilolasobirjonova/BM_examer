import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyBrandToHtml, applyBrandToManifest, DEFAULT_APP_NAME } from '../../vite-plugins/brand.js';

// public/ va index.html statik fayllari (SEO / PWA-lite, Bosqich 7c). fs orqali o'qiladi — build kerak emas.
const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/** PNG IHDR dan (kenglik, balandlik, rang turi) */
function pngInfo(p) {
  const buf = fs.readFileSync(path.join(ROOT, p));
  expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe('manifest.webmanifest', () => {
  // public/ dagi fayl shablon (%APP_NAME%); build vaqtida VITE_APP_NAME bilan almashtiriladi (vite-plugins/brand.js).
  const template = read('public/manifest.webmanifest');
  const manifest = JSON.parse(applyBrandToManifest(template, DEFAULT_APP_NAME));

  it('asosiy maydonlar', () => {
    expect(manifest).toMatchObject({ short_name: 'BM Examer', lang: 'uz', start_url: '/', scope: '/', display: 'standalone' });
    expect(manifest.name).toBeTruthy();
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('shablonda nom qattiq yozilmagan: name/short_name %APP_NAME% orqali, logotip logo.svg', () => {
    const raw = JSON.parse(template);
    expect(raw.short_name).toBe('%APP_NAME%');
    expect(raw.name).toContain('%APP_NAME%');
    expect(raw.icons.some((i) => i.src === '/logo.svg')).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'public/logo.svg'))).toBe(true);
    expect(JSON.parse(applyBrandToManifest(template, 'Maktab 1')).short_name).toBe('Maktab 1');
  });

  it("ikonkalar: 192/512 'any' va 512 'maskable'; fayllar mavjud va o'lchami e'lon qilinganiga teng", () => {
    const png = manifest.icons.filter((i) => i.type === 'image/png');
    const byPurpose = (purpose, size) => png.find((i) => i.purpose === purpose && i.sizes === size);
    expect(byPurpose('any', '192x192')).toBeTruthy();
    expect(byPurpose('any', '512x512')).toBeTruthy();
    expect(byPurpose('maskable', '512x512')).toBeTruthy();
    for (const icon of png) {
      const file = `public${icon.src}`;
      expect(fs.existsSync(path.join(ROOT, file)), file).toBe(true);
      const [w, h] = icon.sizes.split('x').map(Number);
      expect(pngInfo(file)).toEqual({ width: w, height: h });
    }
  });

  it('apple-touch-icon 180x180', () => {
    expect(pngInfo('public/icons/apple-touch-icon-180.png')).toEqual({ width: 180, height: 180 });
  });
});

describe('robots.txt', () => {
  const lines = read('public/robots.txt')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'));
  it('ochiq sahifalar ruxsat, shaxsiy bo\'limlar yopiq', () => {
    expect(lines).toContain('User-agent: *');
    for (const p of ['/login', '/register']) expect(lines).toContain(`Allow: ${p}`);
    for (const p of ['/admin', '/teacher', '/student', '/profile', '/notifications']) expect(lines).toContain(`Disallow: ${p}`);
    expect(lines.some((l) => /^Disallow:\s*\/\s*$/.test(l))).toBe(false); // butun saytni yopib qo'ymaydi
  });
});

describe('index.html', () => {
  const rawHtml = read('index.html').replace(/<!--[\s\S]*?-->/g, ''); // izohlarsiz
  const html = applyBrandToHtml(rawHtml, DEFAULT_APP_NAME);
  it("meta/OG/Twitter/theme-color/manifest/ikonka; canonical va statik robots YO'Q", () => {
    expect(html).toMatch(/<meta name="description" content="[^"]{40,}"/);
    expect(html).toMatch(/<meta name="color-scheme" content="dark"/);
    expect(html).toMatch(/<meta name="theme-color" content="#[0-9a-f]{6}" media="\(prefers-color-scheme: dark\)"/i);
    expect(html).toMatch(/<meta name="theme-color" content="#[0-9a-f]{6}" media="\(prefers-color-scheme: light\)"/i);
    expect(html).toMatch(/property="og:locale" content="uz_UZ"/);
    for (const p of ['og:title', 'og:description', 'og:type', 'og:site_name']) expect(html).toContain(`property="${p}"`);
    expect(html).toMatch(/name="twitter:card" content="summary"/);
    expect(html).not.toMatch(/rel="canonical"/);
    expect(html).not.toMatch(/<meta name="robots"/); // runtime: hooks/useRobots
    expect(html).not.toMatch(/og:image|og:url|twitter:image/); // absolyut URL (domen) noma'lum
    expect(html).toMatch(/<link rel="manifest" href="\/manifest\.webmanifest"/);
    expect(html).toMatch(/<link rel="apple-touch-icon"[^>]+href="\/icons\/apple-touch-icon-180\.png"/);
    expect(html).toMatch(/<html lang="uz"/);
  });
  it('brend: nom %APP_NAME% tokeni orqali (title, og:site_name, og:title), favicon = logo.svg; og:image faqat VITE_SITE_URL bilan', () => {
    expect(rawHtml).toContain('<title>%APP_NAME%</title>');
    expect(rawHtml).toContain('property="og:site_name" content="%APP_NAME%"');
    expect(rawHtml).not.toMatch(/BM Examer/); // qattiq yozilgan nom qolmagan
    expect(rawHtml).toMatch(/<link rel="icon" type="image\/svg\+xml" href="\/logo\.svg"/);
    expect(applyBrandToHtml(rawHtml, 'Maktab 1')).toContain('<title>Maktab 1</title>');
    expect(applyBrandToHtml(rawHtml, 'M', 'https://exam.uz')).toContain('property="og:image" content="https://exam.uz/icons/icon-512.png"');
  });
  it('theme-init.js tashqi sinxron skript (inline emas); meta color-scheme default dark (theme-init.js tizim/saqlangan temaga moslaydi)', () => {
    expect(rawHtml).toMatch(/<script src="\/theme-init\.js"><\/script>/);
    expect(rawHtml).not.toMatch(/<script>(?!\s*<\/script>)/);
  });
  it("Service worker ro'yxatdan o'tkazilmaydi (imtihon ilovasida eskirgan kesh xavfli)", () => {
    expect(html).not.toMatch(/serviceWorker/);
    expect(fs.existsSync(path.join(ROOT, 'public/sw.js'))).toBe(false);
    const main = read('src/main.jsx');
    expect(main).not.toMatch(/serviceWorker/);
  });
});

describe('vite.config.js', () => {
  it("Inter latin shrifti uchun preload plagini bor va font-display swap (fontsource)", () => {
    const cfg = read('vite.config.js');
    expect(cfg).toMatch(/rel: 'preload', as: 'font', type: 'font\/woff2', crossorigin/);
    const css = fs.readFileSync(path.join(ROOT, 'node_modules/@fontsource-variable/inter/wght.css'), 'utf8');
    expect(css).toMatch(/font-display:\s*swap/);
    expect(css).not.toMatch(/font-display:\s*(block|auto|fallback|optional)/);
  });
});

describe('rasm atributlari', () => {
  // Har <img>: decoding="async". Lazy: hammasi, FAQAT imtihondagi joriy savol rasmi (eager) va dekorativ/preview istisno.
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) return walk(full);
      return /\.jsx$/.test(e.name) && !/\.test\./.test(e.name) ? [full] : [];
    });
  const tags = walk(path.join(ROOT, 'src')).flatMap((file) => {
    const src = fs.readFileSync(file, 'utf8');
    return [...src.matchAll(/<img\b[^>]*>/g)].map((m) => ({ file: path.relative(ROOT, file).replace(/\\/g, '/'), tag: m[0] }));
  });

  it('kamida bir nechta <img> topildi', () => {
    expect(tags.length).toBeGreaterThanOrEqual(7);
  });
  it('hammasida decoding="async"', () => {
    const bad = tags.filter((t) => !/decoding="async"/.test(t.tag)).map((t) => t.file);
    expect(bad).toEqual([]);
  });
  it("lazy: ro'yxat/tahlil rasmlari; imtihondagi joriy savol rasmi eager", () => {
    const lazyFiles = ['AnswerReview.jsx', 'AdminTestDetail.jsx', 'AttemptDetail.jsx', 'QuestionCard.jsx', 'Avatar.jsx'];
    for (const f of lazyFiles) {
      const t = tags.filter((x) => x.file.endsWith(f));
      expect(t.length, f).toBeGreaterThan(0);
      t.forEach((x) => expect(x.tag, f).toMatch(/loading="lazy"/));
    }
    const exam = tags.find((x) => x.file.endsWith('QuestionView.jsx') && /qimg__img/.test(x.tag));
    expect(exam.tag).toMatch(/loading="eager"/);
  });
  it('alt atributi har doim bor', () => {
    expect(tags.filter((t) => !/\balt=/.test(t.tag))).toEqual([]);
  });
});

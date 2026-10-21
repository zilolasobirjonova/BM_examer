// Brend (sayt nomi) build-time almashtirish. Manba — `VITE_APP_NAME` (default quyida); src/utils/brand.js bilan bir xil qoida.
//  - index.html: %APP_NAME% (HTML-escape qilinadi), ixtiyoriy VITE_SITE_URL bo'lsa og:image/twitter:image qo'shiladi;
//  - public/manifest.webmanifest: "%APP_NAME%" (JSON-escape): dev'da middleware, build'da dist/ ga yozishdan keyin almashtiriladi.
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from 'vite';

export const DEFAULT_APP_NAME = 'BM Examer';
export const TOKEN = '%APP_NAME%';

export function resolveAppName(value) {
  const name = String(value ?? '').trim();
  return name || DEFAULT_APP_NAME;
}

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escapeJson = (s) => JSON.stringify(s).slice(1, -1);

export function applyBrandToHtml(html, name, siteUrl = '') {
  let out = html.split(TOKEN).join(escapeHtml(name));
  const site = String(siteUrl || '').trim().replace(/\/+$/, '');
  if (site) {
    // og:image absolyut URL talab qiladi — shuning uchun faqat domen berilganda (VITE_SITE_URL).
    const img = escapeHtml(`${site}/icons/icon-512.png`);
    const tags = `    <meta property="og:image" content="${img}" />\n    <meta name="twitter:image" content="${img}" />\n`;
    out = out.replace('</head>', `${tags}  </head>`);
  }
  return out;
}

export function applyBrandToManifest(text, name) {
  return text.split(TOKEN).join(escapeJson(name));
}

export default function brandPlugin() {
  let name = DEFAULT_APP_NAME;
  let site = '';
  let outDir = 'dist';
  let root = '.';
  return {
    name: 'brand',
    configResolved(config) {
      const env = loadEnv(config.mode, config.envDir || config.root, 'VITE_');
      name = resolveAppName(env.VITE_APP_NAME);
      site = env.VITE_SITE_URL || '';
      outDir = config.build.outDir;
      root = config.root;
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => applyBrandToHtml(html, name, site),
    },
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (req, res) => {
        const file = path.join(root, 'public', 'manifest.webmanifest');
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.end(applyBrandToManifest(fs.readFileSync(file, 'utf8'), name));
      });
    },
    writeBundle() {
      const file = path.resolve(root, outDir, 'manifest.webmanifest');
      if (fs.existsSync(file)) fs.writeFileSync(file, applyBrandToManifest(fs.readFileSync(file, 'utf8'), name));
    },
  };
}

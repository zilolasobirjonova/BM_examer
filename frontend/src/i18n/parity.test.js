import { describe, expect, it } from 'vitest';
import { LANGS, PLURAL_FORMS, flatten } from './core';
import uz from './locales/uz/index.js';
import ru from './locales/ru/index.js';
import en from './locales/en/index.js';
import { CODE_HINT_CODES } from '../utils/extractApiError';

// KALIT PARITETI — kelajakda yangi kalit tarjimasiz qolmasligi uchun qo'riqchi.
// Yangi matn qo'shganda uchala tilga (uz, ru, en) bir xil kalit bilan qo'shing; ko'plik: `kalit_one/_few/_many/_other`.
const DICTS = { uz: flatten(uz), ru: flatten(ru), en: flatten(en) };
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

function analyse(dict) {
  const plain = new Set();
  const plural = new Map(); // asos kalit -> shakllar to'plami
  for (const key of Object.keys(dict)) {
    const m = PLURAL_SUFFIX.exec(key);
    if (m) {
      const base = key.slice(0, m.index);
      if (!plural.has(base)) plural.set(base, new Set());
      plural.get(base).add(m[1]);
    } else {
      plain.add(key);
    }
  }
  return { plain, plural };
}

const placeholders = (text) => [...new Set([...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

const INFO = Object.fromEntries(LANGS.map((l) => [l, analyse(DICTS[l])]));
const baseKeys = (l) => new Set([...INFO[l].plain, ...INFO[l].plural.keys()]);

describe('i18n kalit pariteti (uz = manba, ru, en)', () => {
  it("uchala tilda BIR XIL kalitlar to'plami (ko'plik shakllari asos kalit sifatida)", () => {
    for (const l of ['ru', 'en']) {
      const missing = [...baseKeys('uz')].filter((k) => !baseKeys(l).has(k));
      const extra = [...baseKeys(l)].filter((k) => !baseKeys('uz').has(k));
      expect({ lang: l, missing }).toEqual({ lang: l, missing: [] });
      expect({ lang: l, extra }).toEqual({ lang: l, extra: [] });
    }
  });

  it("ko'plik: bir tilda ko'plik bo'lgan kalit boshqa tillarda ham ko'plik (oddiy kalit bilan aralashmaydi)", () => {
    for (const l of LANGS) {
      expect({ lang: l, mixed: [...INFO[l].plural.keys()].filter((k) => INFO[l].plain.has(k)) }).toEqual({ lang: l, mixed: [] });
      expect({ lang: l, pluralBases: [...INFO[l].plural.keys()].sort() }).toEqual({ lang: l, pluralBases: [...INFO.uz.plural.keys()].sort() });
    }
  });

  it("ko'plik shakllari to'liq: ru — one/few/many/other; uz va en — one/other", () => {
    for (const l of LANGS) {
      for (const [base, forms] of INFO[l].plural) {
        expect({ lang: l, base, forms: [...forms].sort() }).toEqual({ lang: l, base, forms: [...PLURAL_FORMS[l]].sort() });
      }
    }
  });

  it('bir xil {placeholder} nomlari (har kalit bo‘yicha barcha shakllar birlashmasi)', () => {
    const collect = (l, base) => {
      const keys = INFO[l].plural.has(base) ? [...INFO[l].plural.get(base)].map((f) => `${base}_${f}`) : [base];
      return [...new Set(keys.flatMap((k) => placeholders(DICTS[l][k])))].sort();
    };
    const bad = [];
    for (const base of baseKeys('uz')) {
      const ref = collect('uz', base);
      for (const l of ['ru', 'en']) {
        if (!baseKeys(l).has(base)) continue;
        const got = collect(l, base);
        if (JSON.stringify(got) !== JSON.stringify(ref)) bad.push(`${l}:${base} -> {${got}} (uz: {${ref}})`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("bo'sh satr yo'q va qiymatlar satr", () => {
    for (const l of LANGS) {
      const empty = Object.entries(DICTS[l]).filter(([, v]) => typeof v !== 'string' || v.trim() === '');
      expect({ lang: l, empty: empty.map(([k]) => k) }).toEqual({ lang: l, empty: [] });
    }
  });

  it('ru matnlarida kirill harflari bor (tarjimasiz uz matni qolmagan); en matnlarida o‘zbekcha belgilar yo‘q', () => {
    const letters = (v) => v.replace(/\{\w+\}/g, '');
    // Kirill harfsiz ru qiymatlar faqat belgi/son/placeholder yoki qisqa umumiy so'z (Email) bo'lishi mumkin.
    const noCyrillic = Object.entries(DICTS.ru).filter(([, v]) => !/[А-Яа-яЁё]/.test(v) && /[a-z]{4,}/i.test(letters(v)));
    expect(noCyrillic.map(([k, v]) => `${k}: ${v}`).filter((x) => !/: (Email|\{title\} — .*)$/.test(x))).toEqual([]);
    // ru qiymat uz bilan AYNAN bir xil lotin matni bo'lmasligi kerak.
    const sameRu = Object.entries(DICTS.ru).filter(([k, v]) => v === DICTS.uz[k] && /[a-z]{4,}/i.test(letters(v)));
    expect(sameRu.map(([k, v]) => `${k}: ${v}`).filter((x) => !/: Email$/.test(x))).toEqual([]);
    const uzMarks = /[og][ʻ'‘’][a-z]|\b(?:sahifa|natija|urinish|savol|javob|parol|bildirishnoma)\b/i;
    const enBad = Object.entries(DICTS.en).filter(([, v]) => uzMarks.test(v.replace(/\b(?:don|can|isn|doesn|hasn|haven)'t\b/gi, '')));
    expect(enBad.map(([k, v]) => `${k}: ${v}`)).toEqual([]);
  });

  it('errors.hint: har bir backend kodi (CODE_HINT_CODES) uchun uchala tilda maslahat bor va nuqta/belgi bilan tugaydi', () => {
    for (const l of LANGS) {
      const codes = Object.keys(DICTS[l])
        .filter((k) => k.startsWith('errors.hint.'))
        .map((k) => k.slice('errors.hint.'.length))
        .sort();
      expect({ lang: l, codes }).toEqual({ lang: l, codes: [...CODE_HINT_CODES].sort() });
      for (const c of CODE_HINT_CODES) {
        expect(/[.!?]$/.test(DICTS[l][`errors.hint.${c}`]), `${l}:${c}`).toBe(true);
      }
    }
  });
});

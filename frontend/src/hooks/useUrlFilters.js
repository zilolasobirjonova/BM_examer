import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

const MAX_PAGE_SIZE = 100;

// Kalit -> URL parametr nomi (ko'rsatilmasa kalitning o'zi); `pageSize` URL'da `page_size`.
const URL_NAMES = { pageSize: 'page_size' };

function read(params, defaults) {
  const out = {};
  for (const [key, def] of Object.entries(defaults)) {
    const raw = params.get(URL_NAMES[key] || key);
    if (typeof def === 'number') {
      const n = Number(raw);
      const valid = raw !== null && Number.isInteger(n) && n >= 1 && (key !== 'pageSize' || n <= MAX_PAGE_SIZE);
      out[key] = valid ? n : def;
    } else {
      out[key] = raw ?? def;
    }
  }
  return out;
}

/**
 * Ro'yxat filtrlari URL query'da (`?search=ali&role=teacher&page=2`): brauzer orqaga/oldinga, sahifani yangilash va
 * tafsilotdan qaytish filtrlarni tiklaydi; havola bilan ulashish mumkin.
 *
 * `defaults` — MODUL darajasidagi o'zgarmas obyekt: { search: '', role: '', ordering: '-created_at', page: 1, pageSize: 20 }.
 * Standart qiymatlar URL'ga yozilmaydi (toza URL). Raqamli maydonlar (page, pageSize) yaroqsiz bo'lsa standartga qaytadi.
 * `update(patch)` har qanday o'zgarishda 1-sahifaga qaytaradi (patch ichida `page` bo'lsa o'sha qoladi) va tarix yozuvi qo'shadi.
 *
 * @returns {[object, (patch: object) => void]}
 */
export default function useUrlFilters(defaults) {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => read(params, defaults), [params, defaults]);

  const update = useCallback(
    (patch) => {
      setParams((prev) => {
        const next = { ...read(prev, defaults), page: 1, ...patch };
        const out = new URLSearchParams(prev);
        for (const key of Object.keys(defaults)) {
          const name = URL_NAMES[key] || key;
          if (next[key] === defaults[key] || next[key] === '' || next[key] == null) out.delete(name);
          else out.set(name, String(next[key]));
        }
        return out;
      });
    },
    [setParams, defaults],
  );

  return [filters, update];
}

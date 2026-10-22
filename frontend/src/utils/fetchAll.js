// Sahifalangan ro'yxatning hammasini oladi (page_size=200, backend max). `fetchPage(page, pageSize)` -> {count, results}.
// Tartiblash oynasi: butun ro'yxat kerak (backend reorder to'liq permutatsiya talab qiladi). Cheklov: 50 sahifa (10 000 yozuv).
export async function fetchAll(fetchPage, { pageSize = 200, maxPages = 50 } = {}) {
  const out = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const data = await fetchPage(page, pageSize);
    const results = data?.results ?? [];
    out.push(...results);
    if (results.length === 0 || results.length < pageSize || out.length >= (data?.count ?? out.length)) break;
  }
  return out;
}

// Yangi element ro'yxat OXIRIGA qo'shilgach, u turgan sahifa (count — qo'shishdan OLDINGI soni).
export const lastPageAfterAdd = (count, pageSize) => Math.max(1, Math.ceil((count + 1) / pageSize));

// JWT tokenlarini saqlash.
//
// QAROR: localStorage (access + refresh).
//  + Sahifa yangilanganda va tablar orasida sessiya saqlanadi (7 kunlik refresh).
//  - XSS bo'lsa, skript tokenni o'qiy oladi. Xotirada (memory) saqlash xavfsizroq, lekin
//    yangilashda sessiya yo'qoladi; httpOnly cookie esa backend o'zgarishini talab qiladi
//    (hozirgi backend JWT'ni JSON ichida qaytaradi). Himoya choralari: React matnni
//    avtomatik escape qiladi, dangerouslySetInnerHTML faqat KaTeX chiqishi uchun
//    (trust:false). Backend'da refresh token ROTATSIYASI va BLACKLIST YOQILGAN:
//    har refresh yangi juftlik qaytaradi, eski refresh bir marta ishlaydi (client.js ga qarang).
//
// Barcha kirish try/catch ichida: private rejim yoki bloklangan storage'da ham ilova
// ishlaydi (token xotira zaxirasida qoladi, sessiya faqat shu sahifa umri uchun).
//
// Manba haqiqati — localStorage (storage ishlasa): boshqa tab chiqib ketsa, bizning xotira
// nusxasi "zombi" sessiyani tiriltirmaydi. Xotira faqat storage YOZA OLMAGANDA (memOnly) ishlatiladi.
//
// EPOCH: clear()/bumpEpoch() da oshadigan hisoblagich. Uzoq davom etayotgan refresh so'rovi
// boshlanishidagi epoch o'zgargan bo'lsa (logout bo'lgan), natijani yozmaydi (client.js).

const ACCESS_KEY = 'bm_access';
const REFRESH_KEY = 'bm_refresh';

let memory = { access: null, refresh: null };
// Qaysi kalitni storage'ga yozib bo'lmadi (xotirada qoladi).
const memOnly = { access: false, refresh: false };
let epoch = 0;

function read(key, memKey) {
  try {
    const v = localStorage.getItem(key);
    if (v) return v;
    // Storage ishlaydi va bo'sh: faqat yozib bo'lmagan token xotirada tirik qoladi.
    return memOnly[memKey] ? memory[memKey] : null;
  } catch {
    return memory[memKey];
  }
}

function write(key, memKey, value) {
  memory[memKey] = value;
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
    memOnly[memKey] = false;
  } catch {
    memOnly[memKey] = Boolean(value);
  }
}

export const tokenStorage = {
  getAccess: () => read(ACCESS_KEY, 'access'),
  getRefresh: () => read(REFRESH_KEY, 'refresh'),
  setAccess: (token) => write(ACCESS_KEY, 'access', token),
  setTokens: ({ access, refresh }) => {
    if (access !== undefined) write(ACCESS_KEY, 'access', access);
    if (refresh !== undefined) write(REFRESH_KEY, 'refresh', refresh);
  },
  clear: () => {
    epoch += 1;
    memory = { access: null, refresh: null };
    memOnly.access = false;
    memOnly.refresh = false;
    try {
      localStorage.removeItem(ACCESS_KEY);
      localStorage.removeItem(REFRESH_KEY);
    } catch {
      /* storage mavjud emas */
    }
  },
  // Boshqa tab storage'ni o'zgartirganda xotira nusxasini yangilash (storage event).
  syncFromStorage: () => {
    try {
      memory = { access: localStorage.getItem(ACCESS_KEY), refresh: localStorage.getItem(REFRESH_KEY) };
      memOnly.access = false;
      memOnly.refresh = false;
    } catch {
      /* storage mavjud emas: xotira o'zgarishsiz */
    }
  },
  getEpoch: () => epoch,
  bumpEpoch: () => {
    epoch += 1;
  },
  hasSession: () => Boolean(read(ACCESS_KEY, 'access') || read(REFRESH_KEY, 'refresh')),
  keys: { ACCESS_KEY, REFRESH_KEY },
};

export default tokenStorage;

// JWT tokenlarini saqlash.
//
// QAROR: localStorage (access + refresh).
//  + Sahifa yangilanganda va tablar orasida sessiya saqlanadi (7 kunlik refresh).
//  - XSS bo'lsa, skript tokenni o'qiy oladi. Xotirada (memory) saqlash xavfsizroq, lekin
//    yangilashda sessiya yo'qoladi; httpOnly cookie esa backend o'zgarishini talab qiladi
//    (hozirgi backend JWT'ni JSON ichida qaytaradi). Himoya choralari: React matnni
//    avtomatik escape qiladi, dangerouslySetInnerHTML faqat KaTeX chiqishi uchun
//    (trust:false), refresh token rotatsiyasi/blacklist hozircha backend'da yo'q.
//
// Barcha kirish try/catch ichida: private rejim yoki bloklangan storage'da ham ilova
// ishlaydi (token xotira zaxirasida qoladi, sessiya faqat shu sahifa umri uchun).

const ACCESS_KEY = 'bm_access';
const REFRESH_KEY = 'bm_refresh';

let memory = { access: null, refresh: null };

function read(key, memKey) {
  try {
    const v = localStorage.getItem(key);
    if (v) return v;
  } catch {
    /* storage mavjud emas */
  }
  return memory[memKey];
}

function write(key, memKey, value) {
  memory[memKey] = value;
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* storage mavjud emas */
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
    memory = { access: null, refresh: null };
    try {
      localStorage.removeItem(ACCESS_KEY);
      localStorage.removeItem(REFRESH_KEY);
    } catch {
      /* storage mavjud emas */
    }
  },
  hasSession: () => Boolean(read(ACCESS_KEY, 'access') || read(REFRESH_KEY, 'refresh')),
  keys: { ACCESS_KEY, REFRESH_KEY },
};

export default tokenStorage;

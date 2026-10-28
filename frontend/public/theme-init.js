// Birinchi paint'dan oldin saqlangan mavzu va rang sxemasini qo'llash (yonib ketishning oldini oladi). Sinxron, tashqi fayl (CSP: inline yo'q).
// Qoidalar src/utils/theme.js bilan BIR XIL (o'zgartirsangiz ikkalasini yangilang; test: src/utils/theme.test.js):
//   bm_theme  = 'light' | 'dark' -> aniq tanlov; 'auto' -> tizim sozlamasi (faqat foydalanuvchi tanlagan bo'lsa); boshqa/bo'sh -> 'dark' (default).
//   bm_scheme = 'blue' | 'emerald' | 'rose'; boshqa/bo'sh -> 'blue' (standart). <html data-scheme> va theme-color meta shunga mos.
(function () {
  var mode = 'dark';
  var scheme = 'blue';
  try {
    var saved = localStorage.getItem('bm_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'auto') mode = saved;
    var savedScheme = localStorage.getItem('bm_scheme');
    if (savedScheme === 'emerald' || savedScheme === 'rose') scheme = savedScheme;
  } catch {
    /* storage yo'q: dark + blue */
  }
  var theme = mode;
  if (mode === 'auto') {
    // matchMedia yo'q/xato bo'lsa — qorong'i
    theme = 'dark';
    try {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      /* dark */
    }
  }
  var doc = document;
  doc.documentElement.setAttribute('data-theme', theme);
  doc.documentElement.setAttribute('data-scheme', scheme);
  // theme-color = shu sxema/rejimdagi --bg (src/utils/theme.js: THEME_COLORS)
  var colors = {
    blue: { dark: '#0b1220', light: '#f6f8fc' },
    emerald: { dark: '#08181a', light: '#f2f8f6' },
    rose: { dark: '#1d0f1f', light: '#fff7fa' },
  }[scheme];
  if (mode !== 'auto') {
    var cs = doc.querySelector('meta[name="color-scheme"]');
    if (cs) cs.setAttribute('content', mode);
  }
  var metas = doc.querySelectorAll('meta[name="theme-color"]');
  for (var i = 0; i < metas.length; i++) {
    var media = metas[i].getAttribute('media') || '';
    var own = /dark/.test(media) ? 'dark' : 'light';
    metas[i].setAttribute('content', colors[mode === 'auto' ? own : theme]);
  }
})();

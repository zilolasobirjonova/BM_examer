// Birinchi paint'dan oldin saqlangan mavzuni qo'llash (yonib ketishning oldini oladi). Sinxron, tashqi fayl (CSP: inline yo'q).
// Qoidalar src/utils/theme.js bilan BIR XIL (o'zgartirsangiz ikkalasini yangilang; test: src/utils/theme.test.js):
//   bm_theme  = 'light' | 'dark' -> aniq tanlov; 'auto' -> tizim sozlamasi (faqat foydalanuvchi tanlagan bo'lsa); boshqa/bo'sh -> 'dark' (default).
//   Eski `bm_scheme` kaliti e'tiborsiz qoldiriladi (palitra bitta — ko'k).
(function () {
  var mode = 'dark';
  try {
    var saved = localStorage.getItem('bm_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'auto') mode = saved;
  } catch {
    /* storage yo'q: dark */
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
  // theme-color = shu rejimdagi --bg (src/utils/theme.js: THEME_COLORS)
  var colors = { dark: '#0b1220', light: '#f6f8fc' };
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

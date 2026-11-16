// Birinchi paint'dan oldin saqlangan mavzuni qo'llash (yonib ketishning oldini oladi). Sinxron, tashqi fayl (CSP: inline yo'q).
// Qoidalar src/utils/theme.js bilan BIR XIL (o'zgartirsangiz ikkalasini yangilang; test: src/utils/theme.test.js):
//   bm_theme = 'light' | 'dark' -> o'sha; boshqa/bo'sh/eski 'auto' -> tizim sozlamasi (prefers-color-scheme); matchMedia yo'q/xato -> 'dark'.
//   Eski `bm_scheme` kaliti e'tiborsiz qoldiriladi (palitra bitta — ko'k).
(function () {
  var theme = null;
  try {
    var saved = localStorage.getItem('bm_theme');
    if (saved === 'light' || saved === 'dark') theme = saved;
  } catch {
    /* storage yo'q: tizim sozlamasi */
  }
  if (!theme) {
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
  var cs = doc.querySelector('meta[name="color-scheme"]');
  if (cs) cs.setAttribute('content', theme);
  var metas = doc.querySelectorAll('meta[name="theme-color"]');
  for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', colors[theme]);
})();

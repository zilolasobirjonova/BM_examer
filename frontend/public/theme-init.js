// Birinchi paint'dan oldin saqlangan mavzuni qo'llash (yonib ketishning oldini oladi). Sinxron, tashqi fayl (CSP: inline yo'q).
// Qoidalar src/utils/theme.js bilan BIR XIL (o'zgartirsangiz ikkalasini yangilang; test: src/utils/theme.test.js):
//   bm_theme = 'light' | 'dark' -> aniq tanlov (eski versiyadan saqlangan qiymatlar shu); boshqa/bo'sh -> 'auto' (tizim sozlamasi).
(function () {
  var mode = 'auto';
  try {
    var saved = localStorage.getItem('bm_theme');
    if (saved === 'light' || saved === 'dark') mode = saved;
  } catch {
    /* storage yo'q: auto */
  }
  var theme = mode;
  if (mode === 'auto') {
    // matchMedia yo'q/xato bo'lsa — qorong'i (avvalgi default)
    theme = 'dark';
    try {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      /* dark */
    }
  }
  var doc = document;
  doc.documentElement.setAttribute('data-theme', theme);
  if (mode === 'auto') return; // index.html dagi meta'lar allaqachon "auto" holatida
  var scheme = doc.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.setAttribute('content', mode);
  var colors = { dark: '#0b1020', light: '#f3f5ff' };
  var metas = doc.querySelectorAll('meta[name="theme-color"]');
  for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', colors[theme]);
})();

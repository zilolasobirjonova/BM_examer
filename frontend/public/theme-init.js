// Birinchi paint'dan oldin saqlangan mavzuni qo'llash (yonib ketishning oldini oladi).
// Default — dark. Tizim sozlamasiga ATAYIN bog'lanmagan. (ThemeContext bilan bir xil kalit: bm_theme)
(function () {
  try {
    var t = localStorage.getItem('bm_theme');
    document.documentElement.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
  } catch {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();

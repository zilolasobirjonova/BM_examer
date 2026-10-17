import axe from 'axe-core';

// jsdom'da layout va hisoblangan ranglar yo'q, shuning uchun `color-contrast` (va rang/layout'ga
// bog'liq tekshiruvlar) bu yerda ISHLAMAYDI. Kontrast brauzerda (Vite dev + axe) alohida tekshirilgan,
// qarang: README "A11y". `region` qoidasi tekshirilmaydi: komponent alohida renderlanganda sahifa
// landmark'lari bo'lmaydi (to'liq sahifa landmark'lari AppLayout/Login testlarida tekshiriladi).
const RULES_OFF = { 'color-contrast': { enabled: false } };

/** @returns {Promise<Array>} axe violations (bo'sh bo'lishi kerak) */
export async function axeViolations(container = document.body, { region = false } = {}) {
  const rules = { ...RULES_OFF, region: { enabled: region } };
  const res = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    rules,
  });
  return res.violations;
}

export function formatViolations(violations) {
  return violations
    .map((v) => `${v.id} (${v.impact}): ${v.help}\n` + v.nodes.map((n) => `  - ${n.target.join(' ')}`).join('\n'))
    .join('\n');
}

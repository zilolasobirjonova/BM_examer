import { useEffect } from 'react';

/**
 * Overlay ochiq bo'lganda `ref` elementidan tashqari BARCHA elementlarni (hamda body'ga portal qilingan dialoglarni)
 * `inert` qiladi: ekran o'quvchi va klaviatura orqadagi sahifaga o'ta olmaydi. Yopilganda hammasi tiklanadi
 * (oldindan inert bo'lganlariga tegilmaydi).
 */
export default function useInertOthers(ref) {
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const changed = [];
    let current = node;
    while (current && current !== document.body) {
      const parent = current.parentElement;
      if (!parent) break;
      for (const sibling of parent.children) {
        if (sibling !== current && !sibling.hasAttribute('inert') && sibling.tagName !== 'SCRIPT') {
          sibling.setAttribute('inert', '');
          changed.push(sibling);
        }
      }
      current = parent;
    }
    return () => changed.forEach((el) => el.removeAttribute('inert'));
  }, [ref]);
}

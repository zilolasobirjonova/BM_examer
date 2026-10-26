import { useEffect } from 'react';

/** `<meta name="description">` ni sahifa uchun almashtiradi va unmount'da avvalgisini tiklaydi (SEO: ochiq sahifalar). */
export default function useMetaDescription(description) {
  useEffect(() => {
    if (!description) return undefined;
    let meta = document.head.querySelector('meta[name="description"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'description');
      document.head.appendChild(meta);
    }
    const previous = meta.getAttribute('content');
    meta.setAttribute('content', description);
    return () => {
      if (created) meta.remove();
      else if (previous != null) meta.setAttribute('content', previous);
    };
  }, [description]);
}

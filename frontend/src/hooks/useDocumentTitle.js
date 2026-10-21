import { useEffect } from 'react';
import { documentTitle } from '../utils/brand';

/** Sahifa sarlavhasini o'rnatadi ("Sarlavha | Brend nomi") va unmount'da avvalgisini tiklaydi. */
export default function useDocumentTitle(title) {
  useEffect(() => {
    const previous = document.title;
    document.title = documentTitle(title);
    return () => {
      document.title = previous;
    };
  }, [title]);
}

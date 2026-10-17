import { useEffect } from 'react';

const APP_NAME = 'BM Examer';

/** Sahifa sarlavhasini o'rnatadi ("Sarlavha | BM Examer") va unmount'da avvalgisini tiklaydi. */
export default function useDocumentTitle(title) {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} | ${APP_NAME}` : APP_NAME;
    return () => {
      document.title = previous;
    };
  }, [title]);
}

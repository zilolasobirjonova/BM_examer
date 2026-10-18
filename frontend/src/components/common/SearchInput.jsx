import { useEffect, useId, useRef, useState } from 'react';
import { FiSearch, FiX } from 'react-icons/fi';
import './SearchInput.css';

/**
 * Qidiruv maydoni (debounce). `onChange(value)` faqat foydalanuvchi yozishni to'xtatganidan keyin
 * (`debounceMs`, default 300) chaqiriladi; Enter darhol yuboradi; tozalash tugmasi darhol "" yuboradi.
 * `defaultValue` — boshlang'ich qiymat. `value` (ixtiyoriy) — TASHQI manba (masalan URL query): u foydalanuvchi
 * yozganidan farq qilib o'zgarsa (brauzer "orqaga"), maydon shunga moslanadi; yozish paytida (hali yuborilmagan) tegmaydi.
 */
export default function SearchInput({
  onChange,
  defaultValue = '',
  value: externalValue,
  label = 'Qidirish',
  placeholder = 'Qidirish…',
  debounceMs = 300,
  className = '',
}) {
  const id = useId();
  const [text, setText] = useState(externalValue ?? defaultValue);
  const onChangeRef = useRef(onChange);
  const lastEmitted = useRef((externalValue ?? defaultValue).trim());

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (externalValue === undefined) return;
    if (externalValue.trim() !== lastEmitted.current) {
      lastEmitted.current = externalValue.trim();
      setText(externalValue);
    }
  }, [externalValue]);

  useEffect(() => {
    const value = text.trim();
    if (value === lastEmitted.current) return undefined;
    const timer = setTimeout(() => {
      // Enter/tozalash allaqachon yuborgan bo'lishi mumkin — takror yubormaymiz.
      if (value === lastEmitted.current) return;
      lastEmitted.current = value;
      onChangeRef.current?.(value);
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [text, debounceMs]);

  const flush = (raw) => {
    const value = raw.trim();
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      onChangeRef.current?.(value);
    }
  };

  return (
    <div className={`search-input ${className}`.trim()}>
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <FiSearch className="search-input__icon" aria-hidden="true" />
      <input
        id={id}
        type="search"
        className="field__input search-input__field"
        value={text}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            flush(text);
          }
        }}
      />
      {text && (
        <button
          type="button"
          className="search-input__clear"
          aria-label="Qidiruvni tozalash"
          onClick={() => {
            setText('');
            flush('');
          }}
        >
          <FiX aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

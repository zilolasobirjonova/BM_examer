import { useId, useRef } from 'react';
import './Tabs.css';

/**
 * Tablar (WAI-ARIA tabs, avtomatik faollashtirish): `role=tablist`, har tab `role=tab` + `aria-selected`,
 * faqat faol tab `tabIndex=0` (roving tabindex), Chap/O'ng, Home, End strelkalari tabni almashtiradi va fokusni ko'chiradi.
 * Panellar HAMMASI DOM'da qoladi (faolmasi `hidden`) — tab almashganda forma/skroll holati yo'qolmaydi.
 *
 * tabs: [{ id, label, content, count? }]. value — faol tab id. onChange(id).
 */
export default function Tabs({ tabs, value, onChange, label, className = '' }) {
  const base = useId();
  const refs = useRef({});
  const tabId = (id) => `${base}-tab-${id}`;
  const panelId = (id) => `${base}-panel-${id}`;

  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === value));

  const onKeyDown = (e) => {
    const last = tabs.length - 1;
    let next = null;
    if (e.key === 'ArrowRight') next = activeIndex === last ? 0 : activeIndex + 1;
    else if (e.key === 'ArrowLeft') next = activeIndex === 0 ? last : activeIndex - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next == null) return;
    e.preventDefault();
    const target = tabs[next];
    onChange?.(target.id);
    refs.current[target.id]?.focus();
  };

  return (
    <div className={`tabs ${className}`.trim()}>
      <div className="tabs__list" role="tablist" aria-label={label}>
        {tabs.map((t, i) => {
          const selected = i === activeIndex;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el;
              }}
              id={tabId(t.id)}
              type="button"
              role="tab"
              className={`tabs__tab ${selected ? 'is-active' : ''}`}
              aria-selected={selected}
              aria-controls={panelId(t.id)}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange?.(t.id)}
              onKeyDown={onKeyDown}
            >
              {t.label}
              {t.count != null && <span className="tabs__count">{t.count}</span>}
            </button>
          );
        })}
      </div>
      {tabs.map((t, i) => (
        <div
          key={t.id}
          id={panelId(t.id)}
          role="tabpanel"
          aria-labelledby={tabId(t.id)}
          className="tabs__panel"
          hidden={i !== activeIndex}
          tabIndex={-1}
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}

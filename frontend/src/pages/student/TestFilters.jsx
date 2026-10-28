import { useId, useState } from 'react';
import { FiChevronDown, FiX } from 'react-icons/fi';
import { SearchInput, Select } from '../../components/common';
import { useI18n } from '../../i18n';
import './TestFilters.css';

/**
 * O'quvchi testlari filtr paneli: asosiy qator (qidiruv, fan, sinf darajasi) + yig'iladigan "Qo'shimcha filtrlar".
 * Holat (qiymatlar) ota komponentda; bu yerda faqat ko'rinish va ochiq/yopiq holat.
 * `extraActive` — faol qo'shimcha filtrlar soni (tugmadagi badge); >0 bo'lsa blok boshida ochiq.
 * `levelEnabled` — til darajasi faqat til tanlanganda yoqiladi.
 */
export default function TestFilters({
  values,
  options,
  onChange,
  onClear,
  extraActive,
  hasFilters,
  levelEnabled,
  resultText,
}) {
  const { t } = useI18n();
  const panelId = useId();
  const [open, setOpen] = useState(extraActive > 0);
  const f = (key) => t(`student.tests.filters.${key}`);

  return (
    <section className="tfilters" aria-label={f('panelLabel')}>
      <div className="tfilters__grid tfilters__grid--main">
        <div className="tfilters__cell tfilters__cell--search">
          <span className="tfilters__label" aria-hidden="true">
            {t('student.tests.searchLabel')}
          </span>
          <SearchInput
            label={t('student.tests.searchLabel')}
            placeholder={t('student.tests.searchPlaceholder')}
            value={values.search}
            onChange={(search) => onChange({ search })}
          />
        </div>
        <Select label={f('bySubject')} value={values.subject} onChange={(subject) => onChange({ subject })} options={options.subject} />
        <Select label={f('byGrade')} value={values.grade} onChange={(grade) => onChange({ grade })} options={options.grade} />
      </div>

      <div className="tfilters__bar">
        <button type="button" className="tfilters__toggle" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
          <span>{f('more')}</span>
          {extraActive > 0 && (
            <>
              <span className="tfilters__badge" aria-hidden="true">
                {extraActive}
              </span>
              <span className="sr-only">{t('student.tests.filters.activeCount', { count: extraActive })}</span>
            </>
          )}
          <FiChevronDown className={`tfilters__chevron${open ? ' is-open' : ''}`} aria-hidden="true" />
        </button>
        <div className="tfilters__summary">
          <span className="tfilters__count" role="status">
            {resultText}
          </span>
          {hasFilters && (
            <button type="button" className="tfilters__clear" onClick={onClear}>
              <FiX aria-hidden="true" />
              {f('clear')}
            </button>
          )}
        </div>
      </div>

      <div id={panelId} className="tfilters__grid tfilters__grid--extra" hidden={!open}>
        <Select label={f('byDifficulty')} value={values.difficulty} onChange={(difficulty) => onChange({ difficulty })} options={options.difficulty} />
        <Select label={f('byLanguage')} value={values.language} onChange={(language) => onChange({ language })} options={options.language} />
        <Select
          label={f('byLevel')}
          value={values.languageLevel}
          onChange={(v) => onChange({ language_level: v })}
          options={options.level}
          disabled={!levelEnabled}
        />
        <Select label={f('byOlympiad')} value={values.olympiad} onChange={(olympiad) => onChange({ olympiad })} options={options.olympiad} />
        <Select label={f('byType')} value={values.access} onChange={(access) => onChange({ access })} options={options.access} />
      </div>
    </section>
  );
}

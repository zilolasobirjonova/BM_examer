import { Select } from '../common';
import { LANGUAGE_LABELS, languageLevelOptions } from '../../utils/languageLevels';

const OPTIONS = languageLevelOptions('Tanlanmagan');

/**
 * Ingliz va Rus tili darajasi: ikkita select (A1..C1 yoki "Tanlanmagan"). Boshqariladigan:
 * values = { english_level, russian_level }, onChange(name, value).
 */
export default function LanguageLevelFields({ values, onChange, errors = {}, disabled = false, idPrefix = 'lang', hints = {} }) {
  return (
    <>
      <Select
        id={`${idPrefix}-english_level`}
        label={`${LANGUAGE_LABELS.en} darajasi`}
        value={values.english_level || ''}
        onChange={(v) => onChange('english_level', v)}
        options={OPTIONS}
        error={errors.english_level}
        hint={hints.english_level}
        disabled={disabled}
      />
      <Select
        id={`${idPrefix}-russian_level`}
        label={`${LANGUAGE_LABELS.ru} darajasi`}
        value={values.russian_level || ''}
        onChange={(v) => onChange('russian_level', v)}
        options={OPTIONS}
        error={errors.russian_level}
        hint={hints.russian_level}
        disabled={disabled}
      />
    </>
  );
}

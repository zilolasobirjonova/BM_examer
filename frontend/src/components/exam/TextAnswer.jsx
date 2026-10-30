import { useId } from 'react';
import { Input } from '../common';
import { useT } from '../../i18n';
import { MAX_TEXT_ANSWER } from '../../hooks/autosaveEngine';
import './Exam.css';

/**
 * Qisqa javob maydoni (short_answer): o'quvchi variant tanlamaydi, javobni o'zi yozadi (son yoki qisqa matn).
 * - type="text" + inputMode="text": javob "[-3;5]", "83 va 15", "√5+1" kabi belgilarni o'z ichiga olishi mumkin
 *   (raqamli klaviaturada minus, nuqtali vergul, harflar yo'q);
 * - maxLength = server chegarasi (200); autocomplete/avtotuzatish/imlo tekshiruvi o'chirilgan (javob "tuzatilib" ketmasin);
 * - fokus olganda maydon ko'rinadigan joyga suriladi (mobil klaviatura va pastki panel ostida qolmasin);
 * - `onChange(matn)` har o'zgarishda; `onCommit()` maydondan chiqilganda (kutayotgan javobni darhol saqlash).
 */
export default function TextAnswer({ value, onChange, onCommit, disabled = false, describedBy }) {
  const t = useT();
  const id = `text-answer-${useId()}`;
  const left = MAX_TEXT_ANSWER - value.length;

  return (
    <div className="text-answer">
      <Input
        id={id}
        label={t('exam.question.answer.label')}
        type="text"
        inputMode="text"
        value={value}
        maxLength={MAX_TEXT_ANSWER}
        placeholder={t('exam.question.answer.placeholder')}
        disabled={disabled}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="done"
        hint={t('exam.question.answer.hint', { left })}
        aria-describedby={[describedBy, `${id}-hint`].filter(Boolean).join(' ')}
        className="text-answer__field"
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => onCommit?.()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur(); // klaviaturani yopadi va javobni saqlaydi
          }
        }}
        onFocus={(e) => {
          const el = e.currentTarget;
          // klaviatura ochilishi bilan (kechikib) maydonni markazga keltiramiz
          setTimeout(() => el.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 250);
        }}
      />
    </div>
  );
}

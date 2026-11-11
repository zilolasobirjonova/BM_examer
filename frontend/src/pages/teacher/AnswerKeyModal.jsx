import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiCheck, FiChevronDown, FiChevronsDown, FiPlus, FiSave, FiX } from 'react-icons/fi';
import { getAnswerKey, saveAnswerKey } from '../../api/tests';
import { Badge, Button, ConfirmModal, ErrorState, Modal, Skeleton } from '../../components/common';
import MathRenderer from '../../components/common/MathRenderer';
import useAsync from '../../hooks/useAsync';
import { useT } from '../../i18n';
import {
  MAX_ACCEPTED,
  DEFAULT_RANGES,
  MAX_ANSWER_LENGTH,
  POINTS_MAX,
  POINTS_MIN,
  addText,
  applyRanges,
  buildPayload,
  choiceLetter,
  countAnswered,
  initialAnswers,
  initialPoints,
  isAnswered,
  isDirty,
  isPointsDirty,
  isMultipleQuestion,
  isShortQuestion,
  letterToIndex,
  mapServerErrors,
  nextUnansweredIndex,
  parsePointsCents,
  removeText,
  setText,
  toggleChoice,
  totalPoints,
} from '../../utils/answerKey';
import { errorWithHint, parseApiError } from '../../utils/extractApiError';
import './AnswerKey.css';

/** Bitta savol qatori (OMR titul kabi): raqam + qisqa matn (2 qator, bosilsa to'liq) + A B C D doirachalari yoki matn maydoni. */
const AnswerRow = memo(function AnswerRow({ question, number, answer, points, pointsInvalid, error, onChange, onPoints }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const q = question;
  const short = isShortQuestion(q);
  const answered = isAnswered(q, answer);
  const multiple = isMultipleQuestion(q);
  const pills = q.question_type === 'true_false';
  const fullId = `ak-full-${q.id}`;
  const errorId = `ak-err-${q.id}`;
  const pointsId = `ak-pts-${q.id}`;

  return (
    <li className={`akrow${answered ? ' is-done' : ' is-todo'}${error ? ' has-error' : ''}`} data-qid={q.id} data-testid="ak-row">
      <div className="akrow__head">
        <span className="akrow__num">{number}.</span>
        <button
          type="button"
          className={`akrow__text${open ? ' is-open' : ''}`}
          aria-expanded={open}
          aria-controls={fullId}
          onClick={() => setOpen((v) => !v)}
          title={open ? t('questions.answerKey.collapse') : t('questions.answerKey.expand')}
        >
          <MathRenderer text={q.text} />
        </button>
        <span className="akrow__state">
          {answered ? (
            <span className="akrow__done">
              <FiCheck aria-hidden="true" />
              <span className="sr-only">{t('questions.answerKey.rowDone')}</span>
            </span>
          ) : (
            <Badge variant="warning">{t('questions.answerKey.rowTodo')}</Badge>
          )}
        </span>
      </div>

      <div className="akrow__points">
        <label htmlFor={pointsId}>{t('questions.answerKey.pointsLabel')}</label>
        <input
          id={pointsId}
          type="number"
          className="akrow__input akrow__pointsinput"
          value={points}
          min={POINTS_MIN}
          max={POINTS_MAX}
          step="0.1"
          inputMode="decimal"
          aria-label={t('questions.answerKey.pointsAria', { n: number })}
          aria-invalid={pointsInvalid || undefined}
          data-ak-points
          onChange={(e) => onPoints(q.id, e.target.value)}
        />
        {pointsInvalid && (
          <span className="akrow__pointserr" role="alert">
            {t('questions.answerKey.pointsInvalid', { min: POINTS_MIN, max: POINTS_MAX })}
          </span>
        )}
      </div>

      {open && (
        <div className="akrow__full" id={fullId}>
          {q.image && <img className="akrow__image" src={q.image} alt={t('questions.card.imageAlt')} loading="lazy" decoding="async" />}
        </div>
      )}

      {short ? (
        <div className="akrow__texts">
          {answer.texts.map((value, i) => (
            <div className="akrow__textrow" key={i}>
              <input
                type="text"
                className="akrow__input"
                value={value}
                maxLength={MAX_ANSWER_LENGTH}
                autoComplete="off"
                spellCheck={false}
                placeholder={i === 0 ? t('questions.answerKey.answerPlaceholder') : t('questions.answerKey.extraPlaceholder')}
                aria-label={i === 0 ? t('questions.answerKey.answerAria', { n: number }) : t('questions.answerKey.extraAria', { n: number, i: i + 1 })}
                aria-describedby={error ? errorId : undefined}
                data-ak-focus
                onChange={(e) => onChange(q.id, setText(answer, i, e.target.value))}
              />
              {i > 0 && (
                <button
                  type="button"
                  className="akrow__iconbtn"
                  aria-label={t('questions.answerKey.removeAria', { n: number, i: i + 1 })}
                  onClick={() => onChange(q.id, removeText(answer, i))}
                >
                  <FiX aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
          {answer.texts.length < MAX_ACCEPTED && (
            <Button variant="secondary" size="sm" icon={<FiPlus aria-hidden="true" />} onClick={() => onChange(q.id, addText(answer))}>
              {t('questions.answerKey.addAccepted')}
            </Button>
          )}
        </div>
      ) : (
        <div
          className={`akrow__bubbles${pills ? ' akrow__bubbles--pills' : ''}`}
          role="group"
          aria-label={t(multiple ? 'questions.answerKey.groupMultiple' : 'questions.answerKey.groupSingle', { n: number })}
        >
          {q.choices.map((c, i) => {
            const on = answer.choices.includes(c.id);
            if (pills) {
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`akbubble akbubble--pill${on ? ' is-on' : ''}`}
                  aria-pressed={on}
                  aria-label={t('questions.answerKey.pillAria', { n: number, text: c.text })}
                  aria-describedby={error ? errorId : undefined}
                  data-ak-focus
                  onClick={() => onChange(q.id, toggleChoice(q, answer, c.id))}
                >
                  {c.text}
                </button>
              );
            }
            return (
              <button
                key={c.id}
                type="button"
                className={`akopt${on ? ' is-on' : ''}`}
                aria-pressed={on}
                aria-label={t('questions.answerKey.optionAria', { n: number, letter: choiceLetter(i), text: c.text })}
                aria-describedby={error ? errorId : undefined}
                data-ak-focus
                onClick={() => onChange(q.id, toggleChoice(q, answer, c.id))}
              >
                <span className={`akbubble${on ? ' is-on' : ''}${multiple ? ' akbubble--square' : ''}`} aria-hidden="true">
                  {choiceLetter(i)}
                </span>
                <span className="akopt__text" aria-hidden="true">
                  <MathRenderer text={c.text} />
                </span>
                {on && <FiCheck className="akopt__check" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
      {error && (
        <p className="akrow__error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </li>
  );
});

/**
 * "Javoblar kaliti" (titul): javobsiz Word importdan keyin avtomatik ochiladi; keyin ham Savollar tabidagi tugma bilan.
 * Barcha savollar sahifalarsiz (GET answer-key), belgilanganlari bitta so'rovda yoziladi (PUT answer-key, atomik).
 * `onClose(saved)` — oyna yopildi (saved: server javobi yoki null). Klaviatura: qatordagi A-F tugmalari variantni belgilaydi
 * (bitta javobli savolda keyingi qatorga o'tadi), Yuqori/Pastga strelkalari qatorlar orasida yuradi.
 */
export default function AnswerKeyModal({ testId, onClose }) {
  const t = useT();
  const { data, error, loading, reload } = useAsync((signal) => getAnswerKey(testId, { signal }), `answer-key:${testId}`);
  const questions = useMemo(() => data?.questions ?? [], [data]);
  const initial = useMemo(() => initialAnswers(questions), [questions]);
  const [edits, setEdits] = useState({}); // faqat o'zgartirilgan savollar; qolganlari `initial` dan
  const initialPts = useMemo(() => initialPoints(questions), [questions]);
  const [pointEdits, setPointEdits] = useState({}); // {id: "1.2"} — faqat o'zgartirilgan ballar
  // "Ball taqsimoti" paneli: telefonda (<=560px) default yopiq (sarlavha ekranni egallamasin), kompyuterda ochiq.
  const [distOpen, setDistOpen] = useState(() => !(typeof window !== 'undefined' && window.matchMedia?.('(max-width: 560px)').matches));
  const [ranges, setRanges] = useState(DEFAULT_RANGES);
  const [rangeError, setRangeError] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [rowErrors, setRowErrors] = useState({});
  const [confirmClose, setConfirmClose] = useState(false);
  const listRef = useRef(null);
  const problemRef = useRef(null);

  const answers = useMemo(() => ({ ...initial, ...edits }), [initial, edits]);
  const total = questions.length;
  const done = countAnswered(questions, answers);
  const points = useMemo(() => ({ ...initialPts, ...pointEdits }), [initialPts, pointEdits]);
  const pointsDirty = useMemo(() => isPointsDirty(initialPts, points), [initialPts, points]);
  const dirty = useMemo(() => isDirty(initial, answers) || pointsDirty, [initial, answers, pointsDirty]);
  const sum = useMemo(() => totalPoints(questions, points), [questions, points]);

  const onPoints = useCallback((qid, value) => {
    setPointEdits((prev) => ({ ...prev, [qid]: value }));
  }, []);

  const setRange = (i, key, value) => {
    setRangeError('');
    setRanges((prev) => prev.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)));
  };

  const applyDistribution = () => {
    const result = applyRanges(questions, points, ranges);
    setRangeError(result.error);
    if (!result.error) {
      setPointEdits(result.points);
      setDistOpen(false); // qo'llangach panel yig'iladi: savollar ro'yxatiga joy qoladi
      toast.success(t('questions.answerKey.rangesApplied'));
    }
  };

  useEffect(() => {
    if (problem) problemRef.current?.focus();
  }, [problem]);

  const onChange = useCallback((qid, next) => {
    setEdits((prev) => ({ ...prev, [qid]: next }));
    setRowErrors((prev) => (prev[qid] ? { ...prev, [qid]: '' } : prev));
  }, []);

  const rowEl = (index) => listRef.current?.querySelectorAll('li[data-qid]')[index] ?? null;
  const focusRow = useCallback((index) => {
    const el = rowEl(index);
    if (!el) return;
    el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    el.querySelector('[data-ak-focus]')?.focus({ preventScroll: true });
  }, []);

  const jumpToUnanswered = () => {
    const active = document.activeElement?.closest?.('li[data-qid]');
    const from = active ? questions.findIndex((q) => String(q.id) === active.dataset.qid) : -1;
    const i = nextUnansweredIndex(questions, answers, from);
    if (i >= 0) focusRow(i);
  };

  // Klaviatura (hodisa delegatsiyasi: qatorlar memo, har biriga alohida handler kerak emas).
  const onKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const li = e.target.closest?.('li[data-qid]');
    if (!li) return;
    const index = questions.findIndex((q) => String(q.id) === li.dataset.qid);
    if (index < 0) return;
    if (e.target.dataset?.akPoints !== undefined) return; // ball maydoni: strelkalar qiymatni o'zgartiradi
    const isText = e.target.tagName === 'INPUT';
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (isText && e.key === 'Enter')) {
      e.preventDefault();
      focusRow(Math.min(Math.max(index + (e.key === 'ArrowUp' ? -1 : 1), 0), total - 1));
      return;
    }
    if (isText || e.target.tagName === 'TEXTAREA') return;
    const q = questions[index];
    const letter = letterToIndex(e.key);
    if (isShortQuestion(q) || letter < 0 || letter >= q.choices.length) return;
    e.preventDefault();
    const current = answers[q.id];
    const choice = q.choices[letter];
    // Bitta javobli savolda klaviatura harfi belgilaydi (olib tashlamaydi) va keyingi qatorga o'tadi.
    const next = isMultipleQuestion(q) || !current.choices.includes(choice.id) ? toggleChoice(q, current, choice.id) : current;
    onChange(q.id, next);
    if (!isMultipleQuestion(q) && index + 1 < total) focusRow(index + 1);
  };

  const save = async () => {
    if (saving) return;
    if (sum.invalid > 0) {
      setProblem(t('questions.answerKey.pointsFix'));
      return;
    }
    const payload = buildPayload(questions, answers, points, initialPts);
    if (payload.length === 0) return;
    setSaving(true);
    setProblem('');
    setRowErrors({});
    try {
      const result = await saveAnswerKey(testId, payload);
      toast.success(
        result.needs_answers_count > 0
          ? t('questions.answerKey.savedPartial', { done: total - result.needs_answers_count, total, left: result.needs_answers_count })
          : t('questions.answerKey.savedAll'),
      );
      onClose(result);
    } catch (err) {
      const parsed = parseApiError(err);
      const { byQuestion, general } = parsed.code === 'answer_key_errors' ? mapServerErrors(err?.response?.data) : { byQuestion: {}, general: '' };
      setRowErrors(byQuestion);
      setProblem(general || errorWithHint(err));
      setSaving(false);
      const firstBad = questions.findIndex((q) => byQuestion[q.id]);
      if (firstBad >= 0) focusRow(firstBad);
    }
  };

  const requestClose = () => {
    if (saving) return;
    if (dirty) setConfirmClose(true);
    else onClose(null);
  };

  const percent = total ? Math.round((done / total) * 100) : 0;

  return (
    <>
      <Modal
        open
        onClose={requestClose}
        title={t('questions.answerKey.title')}
        size="lg"
        mobileFull
        closeOnBackdrop={false}
        footer={
          <>
            <Button variant="secondary" onClick={requestClose} disabled={saving}>
              {t('questions.answerKey.later')}
            </Button>
            <Button icon={<FiSave aria-hidden="true" />} onClick={save} loading={saving} disabled={!dirty || (done === 0 && !pointsDirty) || !data}>
              {t('questions.answerKey.save')}
            </Button>
          </>
        }
      >
        {error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : loading && !data ? (
          <div role="status">
            <span className="sr-only">{t('questions.answerKey.loading')}</span>
            <Skeleton height={18} width="70%" />
            <Skeleton height={44} width="60%" style={{ marginTop: 12 }} />
            <Skeleton height={18} width="50%" style={{ marginTop: 16 }} />
          </div>
        ) : total === 0 ? (
          <p>{t('questions.answerKey.empty')}</p>
        ) : (
          <>
            <div className={`ak-head${distOpen ? ' ak-head--dist-open' : ''}`}>
              <p className="ak-head__intro">{t('questions.answerKey.intro')}</p>
              <div className="ak-progress">
                <p className="ak-progress__label" role="status" aria-live="polite" data-testid="ak-progress">
                  {t('questions.answerKey.progress', { done, total })}
                </p>
                <div
                  className="ak-progress__bar"
                  role="progressbar"
                  aria-label={t('questions.answerKey.progressAria')}
                  aria-valuemin={0}
                  aria-valuemax={total}
                  aria-valuenow={done}
                >
                  <span style={{ width: `${percent}%` }} />
                </div>
                <Button variant="secondary" size="sm" icon={<FiChevronsDown aria-hidden="true" />} onClick={jumpToUnanswered} disabled={done === total}>
                  {t('questions.answerKey.nextTodo')}
                </Button>
              </div>
              <section className="ak-dist" aria-labelledby="ak-dist-title">
                <div className="ak-dist__bar">
                  <h3 className="ak-dist__title" id="ak-dist-title">
                    <button
                      type="button"
                      className="ak-dist__toggle"
                      aria-expanded={distOpen}
                      aria-controls="ak-dist-panel"
                      onClick={() => setDistOpen((v) => !v)}
                    >
                      <FiChevronDown className="ak-dist__chev" aria-hidden="true" />
                      {t('questions.answerKey.distTitle')}
                    </button>
                  </h3>
                  <p className="ak-dist__total" role="status" aria-live="polite" data-testid="ak-total">
                    {t('questions.answerKey.total', { total: sum.total })}
                  </p>
                </div>
                <div className="ak-dist__panel" id="ak-dist-panel" hidden={!distOpen}>
                <div className="ak-dist__rows">
                  {ranges.map((r, i) => (
                    <div className="ak-dist__row" key={i}>
                      <label className="ak-dist__f">
                        <span>{t('questions.answerKey.rangeFrom')}</span>
                        <input type="number" min="1" step="1" inputMode="numeric" value={r.from} onChange={(e) => setRange(i, 'from', e.target.value)} />
                      </label>
                      <label className="ak-dist__f">
                        <span>{t('questions.answerKey.rangeTo')}</span>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          inputMode="numeric"
                          value={r.to}
                          placeholder={t('questions.answerKey.rangeEnd')}
                          onChange={(e) => setRange(i, 'to', e.target.value)}
                        />
                      </label>
                      <label className="ak-dist__f">
                        <span>{t('questions.answerKey.rangePoints')}</span>
                        <input
                          type="number"
                          min={POINTS_MIN}
                          max={POINTS_MAX}
                          step="0.1"
                          inputMode="decimal"
                          value={r.points}
                          onChange={(e) => setRange(i, 'points', e.target.value)}
                        />
                      </label>
                    </div>
                  ))}
                </div>
                <div className="ak-dist__foot">
                  <Button variant="secondary" size="sm" onClick={applyDistribution}>
                    {t('questions.answerKey.applyRanges')}
                  </Button>
                </div>
                {rangeError && (
                  <p className="ak-dist__error" role="alert">
                    {t(rangeError === 'range' ? 'questions.answerKey.rangeInvalid' : 'questions.answerKey.pointsInvalid', { min: POINTS_MIN, max: POINTS_MAX })}
                  </p>
                )}
                </div>
              </section>
              <p className="ak-head__keys">{t('questions.answerKey.keysHint')}</p>
            </div>

            {problem && (
              <p className="ak-problem" role="alert" ref={problemRef} tabIndex={-1}>
                {problem}
              </p>
            )}

            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- klaviatura yorliqlari ichki tugmalardan hodisa delegatsiyasi bilan olinadi */}
            <ol className="ak-list" ref={listRef} onKeyDown={onKeyDown} aria-label={t('questions.answerKey.listAria')}>
              {questions.map((q, i) => (
                <AnswerRow
                  key={q.id}
                  question={q}
                  number={i + 1}
                  answer={answers[q.id]}
                  points={points[q.id]}
                  pointsInvalid={parsePointsCents(points[q.id]) == null}
                  error={rowErrors[q.id]}
                  onChange={onChange}
                  onPoints={onPoints}
                />
              ))}
            </ol>
          </>
        )}
      </Modal>

      <ConfirmModal
        open={confirmClose}
        danger
        title={t('questions.answerKey.discardTitle')}
        confirmLabel={t('questions.answerKey.discardConfirm')}
        cancelLabel={t('questions.answerKey.keepEditing')}
        onConfirm={async () => {
          setConfirmClose(false);
          onClose(null);
        }}
        onCancel={() => setConfirmClose(false)}
      >
        <p>{t('questions.answerKey.discardBody')}</p>
      </ConfirmModal>
    </>
  );
}

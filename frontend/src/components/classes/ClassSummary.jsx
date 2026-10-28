import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiAward, FiDownload, FiGrid } from 'react-icons/fi';
import { getClassSummary } from '../../api/classes';
import { downloadClassFirstCertificate } from '../../api/certificates';
import { saveBlob } from '../../api/download';
import { Button, Checkbox, EmptyState, ErrorState, Input, Modal, RadioGroup, Skeleton } from '../common';
import { useT } from '../../i18n';
import { STATUS_LABELS, label } from '../../utils/labels';
import { classCertificateErrorMessage, summaryCsvBlob, summaryCsvFileName, summaryErrorMessage, tieStudentIds } from '../../utils/classSummary';
import ClassSummaryTable from './ClassSummaryTable';
import './ClassSummaryTable.css';

const TITLE_MAX = 120;
const LEGEND = ['high', 'mid', 'neutral', 'low'];

/** 1-o'rinda tenglik: sertifikat kimga berilishini tanlash (student=<id>). */
function TieDialog({ rows, ids, onCancel, onConfirm }) {
  const t = useT();
  const candidates = rows.filter((r) => ids.includes(r.student.id));
  const [pick, setPick] = useState(String(candidates[0]?.student.id ?? ''));
  const [state, setState] = useState({ busy: false, error: '' });

  const confirm = async () => {
    setState({ busy: true, error: '' });
    try {
      await onConfirm(Number(pick));
    } catch (err) {
      setState({ busy: false, error: classCertificateErrorMessage(err) });
    }
  };

  return (
    <Modal
      open
      onClose={() => !state.busy && onCancel()}
      title={t('classes.classSummary.tie.title')}
      size="sm"
      closeOnBackdrop={!state.busy}
      closeOnEsc={!state.busy}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={state.busy}>
            {t('common.cancel')}
          </Button>
          <Button onClick={confirm} loading={state.busy} disabled={!pick} icon={<FiAward aria-hidden="true" />}>
            {t('classes.classSummary.tie.confirm')}
          </Button>
        </>
      }
    >
      <p>{t('classes.classSummary.tie.body', { count: candidates.length })}</p>
      <RadioGroup
        legend={t('classes.classSummary.tie.legend')}
        value={pick}
        onChange={setPick}
        options={candidates.map((r) => ({ value: String(r.student.id), label: r.student.full_name }))}
      />
      {state.error && (
        <p className="field__error" role="alert">
          {state.error}
        </p>
      )}
    </Modal>
  );
}

/**
 * "Jamlama natijalar" bo'limi (sinf tafsiloti: o'qituvchi va admin). Testlarni tanlash (sinfga biriktirilgan, qoralamasiz;
 * standart — yakunlanganlar) + ixtiyoriy sarlavha -> "Jadvalni ko'rsatish" -> jadval, CSV va 1-o'rin sertifikati.
 * CSV va sertifikat HAR DOIM ko'rsatilgan jadval so'roviga (tests/title) tayanadi, forma keyin o'zgargan bo'lsa ham.
 * @param {{ classId: string|number, tests: { data: any, loading: boolean, error: any, reload: () => void } }} props
 */
export default function ClassSummary({ classId, tests }) {
  const t = useT();
  const available = useMemo(
    () => (tests.data?.results ?? []).filter((x) => (x.assigned_classes_info ?? []).some((c) => String(c.id) === String(classId)) && x.status !== 'draft'),
    [tests.data, classId],
  );
  const defaultIds = useMemo(() => available.filter((x) => x.status === 'completed').map((x) => x.id), [available]);

  const [picked, setPicked] = useState(null); // null = standart (yakunlanganlar), Set = foydalanuvchi tanlovi
  const [title, setTitle] = useState('');
  const [formError, setFormError] = useState('');
  const [result, setResult] = useState({ status: 'idle', data: null, error: '', query: null });
  const [tie, setTie] = useState(null); // 1-o'rindagi o'quvchi id'lari
  const [certBusy, setCertBusy] = useState(false);
  const reqRef = useRef(0);
  const certBusyRef = useRef(false);
  const headingRef = useRef(null);

  // Boshqa sinfga o'tilsa holat tozalanadi; kechikkan javob e'tiborga olinmaydi.
  useEffect(
    () => () => {
      reqRef.current += 1;
    },
    [classId],
  );

  const selectedIds = useMemo(() => {
    const set = picked ?? new Set(defaultIds);
    return available.filter((x) => set.has(x.id)).map((x) => x.id); // tests ro'yxati tartibida
  }, [picked, defaultIds, available]);

  const toggle = (id) => {
    setFormError('');
    setPicked((prev) => {
      const next = new Set(prev ?? defaultIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const show = async (e) => {
    e?.preventDefault();
    if (selectedIds.length === 0) {
      setFormError(t('classes.classSummary.noneSelected'));
      return;
    }
    setFormError('');
    const query = { tests: selectedIds, title: title.trim() };
    const id = ++reqRef.current;
    setResult({ status: 'loading', data: null, error: '', query });
    try {
      const data = await getClassSummary(classId, query);
      if (id !== reqRef.current) return;
      setResult({ status: 'ok', data, error: '', query });
    } catch (err) {
      if (id !== reqRef.current) return;
      setResult({ status: 'error', data: null, error: summaryErrorMessage(err), query });
    }
  };

  useEffect(() => {
    if (result.status === 'ok') headingRef.current?.focus();
  }, [result.status, result.query]);

  const { data, query } = result;
  const stale = result.status === 'ok' && (query.title !== title.trim() || query.tests.join(',') !== selectedIds.join(','));

  const downloadCsv = () => {
    const name = summaryCsvFileName(data);
    saveBlob(summaryCsvBlob(data), name);
    toast.success(t('classes.classSummary.csvDone', { name }), { id: 'class-summary-csv' });
  };

  const requestCertificate = async (studentId) => {
    const name = await downloadClassFirstCertificate(classId, { ...query, student: studentId });
    toast.success(t('classes.classSummary.certificate.done', { name }), { id: 'class-summary-cert' });
  };

  const onCertificate = async () => {
    if (certBusyRef.current) return;
    if (data.first_place_student_ids.length > 1) {
      setTie(data.first_place_student_ids);
      return;
    }
    certBusyRef.current = true;
    setCertBusy(true);
    try {
      await requestCertificate(data.winner_student_id ?? undefined);
    } catch (err) {
      const ids = tieStudentIds(err);
      if (ids) setTie(ids);
      else toast.error(classCertificateErrorMessage(err), { id: 'class-summary-cert' });
    } finally {
      certBusyRef.current = false;
      setCertBusy(false);
    }
  };

  const confirmTie = async (studentId) => {
    await requestCertificate(studentId);
    setTie(null);
  };

  const loadingTests = tests.loading && !tests.data;

  return (
    <section className="class-section" aria-labelledby="class-summary-title" aria-busy={result.status === 'loading'}>
      <div className="class-section__head">
        <h2 id="class-summary-title">{t('classes.classSummary.title')}</h2>
      </div>
      <p className="class-tests__note">{t('classes.classSummary.lead')}</p>

      {tests.error ? (
        <ErrorState message={tests.error.message} onRetry={tests.reload} compact />
      ) : loadingTests ? (
        <div role="status">
          <span className="sr-only">{t('classes.classSummary.testsLoading')}</span>
          <Skeleton height={56} radius="12px" />
        </div>
      ) : available.length === 0 ? (
        <EmptyState compact icon={<FiGrid />} title={t('classes.classSummary.testsEmptyTitle')} description={t('classes.classSummary.testsEmptyDesc')} />
      ) : (
        <form className="card csum__form" onSubmit={show} noValidate>
          <fieldset className="radio-group" aria-describedby={formError ? 'class-summary-form-error' : 'class-summary-tests-hint'}>
            <legend className="radio-group__legend">{t('classes.classSummary.testsLegend')}</legend>
            <p id="class-summary-tests-hint" className="field__hint">
              {t('classes.classSummary.testsHint')}
            </p>
            <div className="radio-group__options">
              {available.map((test) => (
                <Checkbox
                  key={test.id}
                  label={test.title}
                  hint={[test.subject_name, label(STATUS_LABELS, test.status)].filter(Boolean).join(' · ')}
                  checked={selectedIds.includes(test.id)}
                  onChange={() => toggle(test.id)}
                />
              ))}
            </div>
          </fieldset>
          {formError && (
            <p id="class-summary-form-error" className="field__error" role="alert">
              {formError}
            </p>
          )}
          <Input
            label={t('classes.classSummary.titleLabel')}
            hint={t('classes.classSummary.titleHint')}
            value={title}
            maxLength={TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            autoComplete="off"
          />
          <div className="class-section__actions">
            <Button type="submit" icon={<FiGrid aria-hidden="true" />} loading={result.status === 'loading'}>
              {t('classes.classSummary.show')}
            </Button>
          </div>
        </form>
      )}

      <div aria-live="polite">
        {result.status === 'loading' && (
          <div role="status" style={{ marginTop: 16 }}>
            <span className="sr-only">{t('classes.classSummary.loading')}</span>
            <Skeleton height={140} radius="12px" />
          </div>
        )}
        {result.status === 'error' && (
          <div style={{ marginTop: 16 }}>
            <ErrorState title={t('classes.classSummary.failedTitle')} message={result.error} onRetry={show} compact />
          </div>
        )}
      </div>

      {result.status === 'ok' && (
        <div className="csum" style={{ marginTop: 16 }}>
          <h3 ref={headingRef} tabIndex={-1} className="csum__title">
            {t('classes.classSummary.resultTitle')}
          </h3>
          <p className="class-tests__note">
            {t('classes.classSummary.stats', { submitted: data.submitted_students, total: data.student_count })}
          </p>
          {data.incomplete_students > 0 && (
            <p className="class-tests__note" role="note">
              {t('classes.classSummary.incomplete', { count: data.incomplete_students })}
            </p>
          )}
          {stale && (
            <p className="class-tests__note" role="note">
              {t('classes.classSummary.stale')}
            </p>
          )}
          <ul className="csum__legend" aria-label={t('classes.classSummary.legendAria')}>
            {LEGEND.map((tone) => (
              <li key={tone}>
                <span className={`csum__swatch csum__swatch--${tone}`} aria-hidden="true">
                  ●
                </span>
                {t(`classes.classSummary.tone.${tone}`)}
              </li>
            ))}
          </ul>
          <ClassSummaryTable summary={data} />
          <div className="class-section__actions" style={{ marginTop: 14 }}>
            <Button variant="secondary" icon={<FiDownload aria-hidden="true" />} onClick={downloadCsv}>
              {t('classes.classSummary.csv')}
            </Button>
            <Button
              icon={<FiAward aria-hidden="true" />}
              loading={certBusy}
              disabled={!data.certificate_eligible}
              aria-describedby={data.certificate_eligible ? undefined : 'class-summary-cert-reason'}
              onClick={onCertificate}
            >
              {t('classes.classSummary.certificate.button')}
            </Button>
          </div>
          {!data.certificate_eligible && (
            <p id="class-summary-cert-reason" className="class-tests__note">
              {t('classes.classSummary.certificate.notEligible')}
            </p>
          )}
        </div>
      )}

      {tie && <TieDialog rows={data.rows} ids={tie} onCancel={() => setTie(null)} onConfirm={confirmTie} />}
    </section>
  );
}

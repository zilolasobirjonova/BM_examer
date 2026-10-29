import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiCheckCircle, FiDownload, FiFileText, FiInfo, FiUpload, FiX } from 'react-icons/fi';
import { bulkCreateStudents } from '../../api/users';
import { listClasses } from '../../api/classes';
import { downloadFile, saveBlob } from '../../api/download';
import { Button, ConfirmModal, CopyButton, DataTable, FileInput, Modal, RadioGroup, Select } from '../common';
import useAsync from '../../hooks/useAsync';
import { useI18n } from '../../i18n';
import { BULK_MAX_MB, BULK_MAX_ROWS, BULK_TEMPLATE_URL, accountsToCsv, accountsToTsv, validateBulkFile } from '../../utils/bulkStudents';
import { extractApiError, parseApiError } from '../../utils/extractApiError';
import { gradeOptions, parseGrade } from '../../utils/grades';
import { localIsoDate } from '../../utils/formatDate';
import './Users.css';

const pad = (n) => String(n).padStart(2, '0');
const formatElapsed = (ms) => `${pad(Math.floor(ms / 60000))}:${pad(Math.floor(ms / 1000) % 60)}`;
const today = () => localIsoDate();

/**
 * "O'quvchilarni fayldan yaratish" (admin va o'qituvchi). `classId` berilsa (sinf tafsilotidan) sinf oldindan tanlangan;
 * aks holda ixtiyoriy sinf tanlovi (o'qituvchi — o'z sinflari, admin — hammasi). Bosqichlar: forma -> kutish (progress,
 * bekor qilish, double-submit yo'q) -> natija (json jadval | xlsx fayl | qatorma-qator xatolar).
 * Parollar faqat shu komponent state'ida: oyna yopilganda yo'qoladi, hech qayerga yozilmaydi.
 * `onDone()` — muvaffaqiyatda (yoki server ishni bajargan bo'lishi mumkin bo'lgan holatlarda) ro'yxatlarni yangilash uchun.
 */
export default function BulkStudentsModal({ classId = null, className = '', showOwner = false, onClose, onDone }) {
  const { t, tx } = useI18n();
  const gradeOptionList = gradeOptions(t('users.bulk.gradeNone'));
  const nameOrderOptions = [
    { value: 'last_first', label: t('users.bulk.nameOrder.lastFirst'), description: t('users.bulk.nameOrder.lastFirstDesc') },
    { value: 'first_last', label: t('users.bulk.nameOrder.firstLast'), description: t('users.bulk.nameOrder.firstLastDesc') },
  ];
  const responseOptions = [
    { value: 'xlsx', label: t('users.bulk.response.xlsx'), description: t('users.bulk.response.xlsxDesc') },
    { value: 'json', label: t('users.bulk.response.json'), description: t('users.bulk.response.jsonDesc') },
  ];
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [nameOrder, setNameOrder] = useState('last_first');
  const [response, setResponse] = useState('xlsx');
  const [pickedClass, setPickedClass] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [phase, setPhase] = useState('form'); // form | busy | json | xlsx | errors
  const [banner, setBanner] = useState(null); // { message, tone: 'error' | 'info' }
  const [result, setResult] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [confirmClose, setConfirmClose] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [templateBusy, setTemplateBusy] = useState(false);
  const busyRef = useRef(false);
  const abortRef = useRef(null);
  const panelRef = useRef(null);

  const classes = useAsync(
    (signal) => (classId ? Promise.resolve(null) : listClasses({ page_size: 200, ordering: 'name' }, { signal })),
    `bulk-classes:${classId || ''}`,
  );
  const classOptions = [
    { value: '', label: t('users.bulk.classNone') },
    ...(classes.data?.results ?? []).filter((c) => c.can_edit !== false).map((c) => ({ value: String(c.id), label: showOwner && c.owner_name ? `${c.name} (${c.owner_name})` : c.name })),
  ];
  const effectiveClass = classId || pickedClass;

  // Kutish: o'tgan vaqt hisoblagichi + sahifani yopish/yangilashdan ogohlantirish.
  useEffect(() => {
    if (phase !== 'busy') return undefined;
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - started), 1000);
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      clearInterval(timer);
      window.removeEventListener('beforeunload', warn);
    };
  }, [phase]);

  // Fazalar almashganda fokus natija/kutish paneliga (ekran o'quvchi o'qiydi, fokus yo'qolmaydi).
  useEffect(() => {
    if (phase !== 'form') panelRef.current?.focus();
  }, [phase]);

  // Unmount: davom etayotgan so'rov bekor qilinadi.
  useEffect(() => () => abortRef.current?.abort(), []);

  const onFile = (next) => {
    setFile(next);
    setFileError(next ? validateBulkFile(next) : '');
    setBanner(null);
  };

  const downloadTemplate = async () => {
    if (templateBusy) return;
    setTemplateBusy(true);
    try {
      const name = await downloadFile(BULK_TEMPLATE_URL, { fallbackName: 'oquvchilar_shablon.xlsx' });
      toast.success(t('users.bulk.file.templateDone', { name }));
    } catch (err) {
      toast.error(extractApiError(err, t('users.bulk.file.templateFailed')));
    } finally {
      setTemplateBusy(false);
    }
  };

  const submit = async (e) => {
    e?.preventDefault();
    if (busyRef.current) return; // double-submit himoyasi
    if (!file) {
      setFileError(t('users.bulk.file.pickFirst'));
      return;
    }
    const problem = validateBulkFile(file);
    if (problem) {
      setFileError(problem);
      return;
    }
    busyRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setBanner(null);
    setElapsed(0);
    setPhase('busy');
    try {
      const res = await bulkCreateStudents({ file, classId: effectiveClass || undefined, nameOrder, response, gradeLevel: parseGrade(gradeLevel) ?? undefined }, { signal: controller.signal });
      if (res.kind === 'xlsx') {
        const name = res.filename || `oquvchilar_${today()}.xlsx`;
        saveBlob(res.blob, name);
        setResult({ blob: res.blob, name, created: res.created });
        setPhase('xlsx');
      } else {
        setResult({ created: res.data.created, classAdded: res.data.class_added, accounts: res.data.accounts || [] });
        setPhase('json');
      }
      setAcknowledged(false);
      onDone?.();
    } catch (err) {
      if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') {
        setBanner({ tone: 'info', message: t('users.bulk.cancelled') });
        setPhase('form');
        onDone?.(); // server ishni bajargan bo'lishi mumkin: ro'yxat yangilansin
      } else if (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT') {
        setBanner({ tone: 'error', message: t('users.bulk.timeout') });
        setPhase('form');
        onDone?.();
      } else {
        const parsed = parseApiError(err);
        const rows = err?.response?.data?.errors;
        if (parsed.code === 'import_errors' && Array.isArray(rows)) {
          setResult({ errors: rows, message: parsed.message });
          setPhase('errors');
        } else {
          setBanner({ tone: 'error', message: parsed.hint ? `${parsed.message} ${parsed.hint}` : parsed.message });
          setPhase('form');
        }
      }
    } finally {
      busyRef.current = false;
      abortRef.current = null;
    }
  };

  const cancelRequest = () => abortRef.current?.abort();

  const requestClose = () => {
    if (phase === 'busy') return;
    if (phase === 'json' && !acknowledged) {
      setConfirmClose(true);
      return;
    }
    onClose();
  };

  const downloadCsv = () => {
    saveBlob(new Blob([accountsToCsv(result.accounts)], { type: 'text/csv;charset=utf-8' }), `oquvchilar_${today()}.csv`);
    setAcknowledged(true);
  };

  const backToForm = () => {
    setResult(null);
    setPhase('form');
  };

  let footer;
  if (phase === 'busy') {
    footer = (
      <Button variant="secondary" icon={<FiX aria-hidden="true" />} onClick={cancelRequest}>
        {t('users.bulk.cancel')}
      </Button>
    );
  } else if (phase === 'json') {
    footer = (
      <>
        <Button variant="secondary" icon={<FiDownload aria-hidden="true" />} onClick={downloadCsv}>
          {t('users.bulk.downloadCsv')}
        </Button>
        <CopyButton
          text={accountsToTsv(result.accounts)}
          label={t('users.bulk.copyAll')}
          ariaLabel={t('users.bulk.copyAllAria')}
          successMessage={t('users.bulk.copiedAccounts', { count: result.accounts.length })}
          onCopied={() => setAcknowledged(true)}
        />
        <Button onClick={requestClose}>{t('common.close')}</Button>
      </>
    );
  } else if (phase === 'xlsx') {
    footer = (
      <>
        <Button variant="secondary" icon={<FiDownload aria-hidden="true" />} onClick={() => saveBlob(result.blob, result.name)}>
          {t('users.bulk.redownload')}
        </Button>
        <Button onClick={requestClose}>{t('common.close')}</Button>
      </>
    );
  } else if (phase === 'errors') {
    footer = (
      <>
        <Button variant="secondary" onClick={backToForm}>
          {t('users.bulk.pickOther')}
        </Button>
        <Button onClick={requestClose}>{t('common.close')}</Button>
      </>
    );
  } else {
    footer = (
      <>
        <Button variant="secondary" onClick={requestClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" form="bulk-students-form" icon={<FiUpload aria-hidden="true" />}>
          {t('users.bulk.submit')}
        </Button>
      </>
    );
  }

  const accountColumns = [
    { key: 'row', header: t('users.bulk.colRow'), width: 70, render: (a) => a.row },
    { key: 'full_name', header: t('users.bulk.colName'), className: 'wrap', render: (a) => a.full_name },
    { key: 'username', header: t('users.bulk.colLogin'), render: (a) => <code>{a.username}</code> },
    { key: 'temporary_password', header: t('users.bulk.colPassword'), render: (a) => <code className="bulk__pass">{a.temporary_password}</code> },
  ];
  const errorColumns = [
    { key: 'row', header: t('users.bulk.colRow'), width: 80, render: (r) => r.row },
    {
      key: 'errors',
      header: t('users.bulk.colErrors'),
      className: 'wrap',
      render: (r) => (
        <ul className="bulk__row-errors">
          {(r.errors || []).map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      ),
    },
  ];

  const title = phase === 'json' || phase === 'xlsx' ? t('users.bulk.doneTitle') : phase === 'errors' ? t('users.bulk.errorsTitle') : t('users.bulk.title');

  return (
    <>
      <Modal open onClose={requestClose} title={title} size="lg" closeOnBackdrop={false} closeOnEsc={phase !== 'busy'} footer={footer}>
        <form id="bulk-students-form" hidden={phase !== 'form'} onSubmit={submit} noValidate className="bulk__form">
          {banner && (
            <p className={`bulk__banner bulk__banner--${banner.tone}`} role={banner.tone === 'error' ? 'alert' : 'status'}>
              {banner.tone === 'error' ? <FiAlertTriangle aria-hidden="true" /> : <FiInfo aria-hidden="true" />}
              <span>{banner.message}</span>
            </p>
          )}

          <div className="bulk__section">
            <FileInput
              label={t('users.bulk.file.label')}
              accept=".xlsx,.csv"
              value={file}
              onChange={onFile}
              error={fileError || undefined}
              hint={t('users.bulk.file.hint', { mb: BULK_MAX_MB, rows: BULK_MAX_ROWS })}
              clearLabel={t('users.bulk.file.clear')}
              data-autofocus
            />
            <Button variant="ghost" size="sm" icon={<FiFileText aria-hidden="true" />} onClick={downloadTemplate} loading={templateBusy}>
              {t('users.bulk.file.template')}
            </Button>
          </div>

          {classId ? (
            <p className="bulk__class">
              {tx('users.bulk.classFixed', { name: <strong>{className}</strong> })}
            </p>
          ) : (
            <Select
              label={t('users.bulk.classSelect')}
              value={pickedClass}
              onChange={setPickedClass}
              options={classOptions}
              disabled={classes.loading}
              hint={classes.error ? t('users.bulk.classLoadError', { message: classes.error.message }) : t('users.bulk.classHint')}
            />
          )}

          <Select
            label={t('users.bulk.gradeLabel')}
            value={gradeLevel}
            onChange={setGradeLevel}
            options={gradeOptionList}
            hint={t('users.bulk.gradeHint')}
          />

          <RadioGroup
            legend={t('users.bulk.nameOrder.legend')}
            options={nameOrderOptions}
            value={nameOrder}
            onChange={setNameOrder}
            layout="inline"
            hint={t('users.bulk.nameOrder.hint')}
          />
          <RadioGroup legend={t('users.bulk.response.legend')} options={responseOptions} value={response} onChange={setResponse} />

          <p className="users-note" role="note">
            <FiInfo aria-hidden="true" />
            <span>{tx('users.bulk.note', { b1: <strong>{t('users.bulk.noteB1')}</strong>, b2: <strong>{t('users.bulk.noteB2')}</strong> })}</span>
          </p>
        </form>

        {phase !== 'form' && (
          <section ref={panelRef} tabIndex={-1} className="bulk__panel" aria-labelledby="bulk-panel-title">
            {phase === 'busy' && (
              <>
                <h3 id="bulk-panel-title" className="bulk__panel-title">
                  {t('users.bulk.busyTitle')}
                </h3>
                <p role="status">{t('users.bulk.busyBody')}</p>
                <div className="bulk__bar" aria-hidden="true">
                  <span />
                </div>
                <p className="bulk__elapsed" aria-hidden="true">
                  {t('users.bulk.elapsed', { time: formatElapsed(elapsed) })}
                </p>
              </>
            )}

            {phase === 'json' && result && (
              <>
                <h3 id="bulk-panel-title" className="bulk__panel-title">
                  <FiCheckCircle aria-hidden="true" /> {t('users.bulk.created', { count: Number(result.created) || 0 })}
                </h3>
                {effectiveClass ? <p>{t('users.bulk.classAdded', { count: Number(result.classAdded) || 0 })}</p> : null}
                <p className="users-note users-note--warn" role="note">
                  <FiAlertTriangle aria-hidden="true" />
                  <span>{tx('users.bulk.passOnce', { bold: <strong>{t('users.bulk.passOnceBold')}</strong> })}</span>
                </p>
                <DataTable caption={t('users.bulk.accountsCaption')} columns={accountColumns} rows={result.accounts} getRowKey={(a) => `${a.row}:${a.username}`} />
              </>
            )}

            {phase === 'xlsx' && result && (
              <>
                <h3 id="bulk-panel-title" className="bulk__panel-title">
                  <FiCheckCircle aria-hidden="true" /> {result.created != null ? t('users.bulk.created', { count: Number(result.created) || 0 }) : t('users.bulk.doneTitle')}
                </h3>
                <p>{tx('users.bulk.xlsxDone', { name: <strong>{result.name}</strong> })}</p>
                <p className="users-note users-note--warn" role="note">
                  <FiAlertTriangle aria-hidden="true" />
                  <span>{tx('users.bulk.xlsxWarn', { b: <strong>{t('users.bulk.xlsxWarnBold')}</strong> })}</span>
                </p>
              </>
            )}

            {phase === 'errors' && result && (
              <>
                <h3 id="bulk-panel-title" className="bulk__panel-title">
                  <FiAlertTriangle aria-hidden="true" /> {t('users.bulk.errorsHeading', { count: result.errors.length })}
                </h3>
                <p role="alert">{t('users.bulk.errorsBody')}</p>
                <DataTable caption={t('users.bulk.errorsCaption')} columns={errorColumns} rows={result.errors} getRowKey={(r) => r.row} />
              </>
            )}
          </section>
        )}
      </Modal>

      <ConfirmModal
        open={confirmClose}
        title={t('users.bulk.confirmTitle')}
        confirmLabel={t('users.bulk.confirmYes')}
        cancelLabel={t('users.bulk.confirmBack')}
        danger
        onConfirm={async () => {
          setConfirmClose(false);
          onClose();
        }}
        onCancel={() => setConfirmClose(false)}
      >
        <p>{t('users.bulk.confirmBody')}</p>
      </ConfirmModal>
    </>
  );
}

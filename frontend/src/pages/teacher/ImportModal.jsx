import { useEffect, useRef, useState } from 'react';
import { FiDownload, FiUpload } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { IMPORT_TEMPLATE_URL, importBankQuestions, importQuestions } from '../../api/questions';
import { downloadFile } from '../../api/download';
import { Button, FileInput, Modal } from '../../components/common';
import { useI18n } from '../../i18n';
import { validateExcelFile } from '../../utils/excel';
import { errorWithHint, parseApiError } from '../../utils/extractApiError';

const MAX_SHOWN_ROWS = 100;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Excel'dan savollarni import qilish. Hammasi atomik: bitta qator xato bo'lsa HECH narsa qo'shilmaydi va xato qatorlar
 * raqami bilan ko'rsatiladi (import_errors). Faqat draft testda (chaqiruvchi tekshiradi; backend ham 409 beradi); bankka import — cheklovsiz.
 */
/** `bankId` berilsa savollar bankka (bank_id), aks holda testga (test_id) import qilinadi. */
export default function ImportModal({ testId, bankId, onClose, onImported }) {
  const { t, tx } = useI18n();
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [problem, setProblem] = useState(null); // { message, rows: [{row, errors[]}] }
  const problemRef = useRef(null);

  useEffect(() => {
    if (problem) problemRef.current?.focus();
  }, [problem]);

  const pick = (next) => {
    setProblem(null);
    if (!next) {
      setFile(null);
      setFileError('');
      return;
    }
    const msg = validateExcelFile(next);
    setFileError(msg);
    setFile(msg ? null : next);
  };

  const downloadTemplate = async () => {
    setDownloading(true);
    setProblem(null);
    try {
      const name = await downloadFile(IMPORT_TEMPLATE_URL, { fallbackName: 'questions_template.xlsx' });
      toast.success(t('teacher.import.templateDownloaded', { name }));
    } catch (err) {
      setProblem({ message: t('teacher.import.templateFailed', { error: errorWithHint(err) }), rows: [] });
    } finally {
      setDownloading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (uploading) return;
    if (!file) {
      setFileError(t('teacher.import.pickFirst'));
      return;
    }
    setUploading(true);
    setProblem(null);
    try {
      const result = await (bankId != null ? importBankQuestions(bankId, file) : importQuestions(testId, file));
      onImported(result.created ?? 0);
    } catch (err) {
      const parsed = parseApiError(err);
      const rows = parsed.code === 'import_errors' && Array.isArray(err?.response?.data?.errors) ? err.response.data.errors : [];
      setProblem({ message: errorWithHint(err), rows });
      setUploading(false);
    }
  };

  const close = () => {
    if (!uploading) onClose();
  };
  const shownRows = problem?.rows.slice(0, MAX_SHOWN_ROWS) ?? [];

  return (
    <Modal
      open
      onClose={close}
      title={t('questions.tab.import')}
      size="lg"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={uploading}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="import-form" icon={<FiUpload aria-hidden="true" />} loading={uploading}>
            {t('teacher.import.upload')}
          </Button>
        </>
      }
    >
      <div className="import-help">
        <p>
          {tx('teacher.import.help', {
            xlsx: <strong>.xlsx</strong>,
            text: <code>text</code>,
            correct: <code>correct</code>,
            b: <code>B</code>,
            ac: <code>A,C</code>,
            type: <code>type</code>,
            optionA: <code>option_a</code>,
            optionF: <code>option_f</code>,
            points: <code>points</code>,
            difficulty: <code>difficulty</code>,
            hasFormula: <code>has_formula</code>,
            v1: <code>0,9</code>,
            v2: <code>0.9</code>,
          })}
        </p>
        <p>{t('teacher.import.atomic')}</p>
        <Button variant="secondary" size="sm" icon={<FiDownload aria-hidden="true" />} onClick={downloadTemplate} loading={downloading}>
          {t('teacher.import.template')}
        </Button>
      </div>

      <form id="import-form" onSubmit={submit} noValidate>
        <FileInput
          label={t('teacher.import.fileLabel')}
          accept={`.xlsx,${XLSX_MIME}`}
          value={file}
          onChange={pick}
          error={fileError}
          disabled={uploading}
          hint={t('teacher.import.fileHint')}
        />
      </form>

      {problem && (
        <div className="import-problem" role="alert" ref={problemRef} tabIndex={-1}>
          <p className="import-problem__title">{problem.message}</p>
          {shownRows.length > 0 && (
            <>
              {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- skroll hududi klaviatura bilan fokuslanishi shart (axe: scrollable-region-focusable) */}
              <div className="import-problem__scroll" role="region" aria-label={t('teacher.import.errorRows')} tabIndex={0}>
                <table className="import-errors">
                  <caption className="sr-only">{t('teacher.import.errorCaption')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('teacher.import.colRow')}</th>
                      <th scope="col">{t('teacher.import.colError')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownRows.map((r) => (
                      <tr key={r.row}>
                        <th scope="row">{r.row}</th>
                        <td>
                          <ul>
                            {(r.errors || []).map((m, i) => (
                              <li key={i}>{m}</li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {problem.rows.length > MAX_SHOWN_ROWS && (
                <p className="import-problem__more">{t('teacher.import.more', { count: problem.rows.length - MAX_SHOWN_ROWS })}</p>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

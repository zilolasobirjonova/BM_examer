import { useEffect, useRef, useState } from 'react';
import { FiDownload, FiUpload } from 'react-icons/fi';
import toast from 'react-hot-toast';
import {
  IMPORT_TEMPLATE_URL,
  IMPORT_WORD_TEMPLATE_URL,
  importBankQuestions,
  importBankQuestionsWord,
  importQuestions,
  importQuestionsWord,
} from '../../api/questions';
import { downloadFile } from '../../api/download';
import { Button, FileInput, Modal } from '../../components/common';
import { useI18n } from '../../i18n';
import { validateExcelFile, validateWordFile } from '../../utils/excel';
import { errorWithHint, parseApiError } from '../../utils/extractApiError';

const MAX_SHOWN_ROWS = 100;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * Excel (.xlsx) yoki Word (.docx) dan savollarni import qilish (`initialMode`: 'xlsx' | 'docx'). Hammasi atomik: bitta qator xato bo'lsa HECH narsa qo'shilmaydi va xato qatorlar
 * raqami bilan ko'rsatiladi (import_errors). Faqat draft testda (chaqiruvchi tekshiradi; backend ham 409 beradi); bankka import — cheklovsiz.
 * Word fayl javobsiz bo'lsa ham import qilinadi: `onImported(created, result)` — result.needs_answers_count > 0 bo'lsa chaqiruvchi
 * (QuestionsTab) "Javoblar kaliti" oynasini ochadi.
 */
/** `bankId` berilsa savollar bankka (bank_id), aks holda testga (test_id) import qilinadi. */
export default function ImportModal({ testId, bankId, onClose, onImported, initialMode = 'xlsx' }) {
  const { t, tx } = useI18n();
  const [mode, setMode] = useState(initialMode === 'docx' ? 'docx' : 'xlsx');
  const isWord = mode === 'docx';
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [problem, setProblem] = useState(null); // { message, rows: [{row, errors[]}] }
  const problemRef = useRef(null);

  useEffect(() => {
    if (problem) problemRef.current?.focus();
  }, [problem]);

  const switchMode = (next) => {
    if (next === mode || uploading) return;
    setMode(next);
    setFile(null);
    setFileError('');
    setProblem(null);
  };

  const pick = (next) => {
    setProblem(null);
    if (!next) {
      setFile(null);
      setFileError('');
      return;
    }
    const msg = (isWord ? validateWordFile : validateExcelFile)(next);
    setFileError(msg);
    setFile(msg ? null : next);
  };

  const downloadTemplate = async () => {
    setDownloading(true);
    setProblem(null);
    try {
      const name = await downloadFile(isWord ? IMPORT_WORD_TEMPLATE_URL : IMPORT_TEMPLATE_URL, {
        fallbackName: isWord ? 'questions_template.docx' : 'questions_template.xlsx',
      });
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
      setFileError(t(isWord ? 'teacher.import.pickFirstWord' : 'teacher.import.pickFirst'));
      return;
    }
    setUploading(true);
    setProblem(null);
    try {
      const send = isWord
        ? bankId != null
          ? importBankQuestionsWord
          : importQuestionsWord
        : bankId != null
          ? importBankQuestions
          : importQuestions;
      const result = await send(bankId != null ? bankId : testId, file);
      onImported(result.created ?? 0, result);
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
      <fieldset className="import-mode" disabled={uploading}>
        <legend>{t('teacher.import.modeLabel')}</legend>
        {[
          ['xlsx', 'teacher.import.modeExcel'],
          ['docx', 'teacher.import.modeWord'],
        ].map(([id, key]) => (
          <label key={id} className="import-mode__opt">
            <input type="radio" name="import-mode" value={id} checked={mode === id} onChange={() => switchMode(id)} />
            {t(key)}
          </label>
        ))}
      </fieldset>

      <div className="import-help">
        <p>
          {isWord
            ? tx('teacher.import.helpWord', {
                docx: <strong>.docx</strong>,
                q: <code>{t('teacher.import.tok.question')}</code>,
                tags: <code>{t('teacher.import.tok.tags')}</code>,
                opts: <code>{t('teacher.import.tok.options')}</code>,
                ans: <code>{t('teacher.import.tok.answer')}</code>,
                multi: <code>{t('teacher.import.tok.multi')}</code>,
                tf: <code>{t('teacher.import.tok.tf')}</code>,
                formula: <code>$x^2$</code>,
              })
            : tx('teacher.import.help', {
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
        <p>{t(isWord ? 'teacher.import.shortHelpWord' : 'teacher.import.shortHelp')}</p>
        {isWord && <p>{t('teacher.import.noAnswersHelpWord')}</p>}
        <p>{t(isWord ? 'teacher.import.atomicWord' : 'teacher.import.atomic')}</p>
        <Button variant="secondary" size="sm" icon={<FiDownload aria-hidden="true" />} onClick={downloadTemplate} loading={downloading}>
          {t('teacher.import.template')}
        </Button>
      </div>

      <form id="import-form" onSubmit={submit} noValidate>
        <FileInput
          key={mode}
          label={t(isWord ? 'teacher.import.fileLabelWord' : 'teacher.import.fileLabel')}
          accept={isWord ? `.docx,${DOCX_MIME}` : `.xlsx,${XLSX_MIME}`}
          value={file}
          onChange={pick}
          error={fileError}
          disabled={uploading}
          hint={t(isWord ? 'teacher.import.fileHintWord' : 'teacher.import.fileHint')}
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
                      <th scope="col">{t(isWord ? 'teacher.import.colQuestion' : 'teacher.import.colRow')}</th>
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

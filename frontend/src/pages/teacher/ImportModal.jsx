import { useEffect, useRef, useState } from 'react';
import { FiDownload, FiUpload } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { IMPORT_TEMPLATE_URL, importBankQuestions, importQuestions } from '../../api/questions';
import { downloadFile } from '../../api/download';
import { Button, FileInput, Modal } from '../../components/common';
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
      toast.success(`Shablon yuklab olindi: ${name}`);
    } catch (err) {
      setProblem({ message: `Shablonni yuklab bo'lmadi: ${errorWithHint(err)}`, rows: [] });
    } finally {
      setDownloading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (uploading) return;
    if (!file) {
      setFileError('Avval .xlsx faylni tanlang.');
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
      title="Excel'dan import"
      size="lg"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={uploading}>
            Bekor qilish
          </Button>
          <Button type="submit" form="import-form" icon={<FiUpload aria-hidden="true" />} loading={uploading}>
            Yuklash
          </Button>
        </>
      }
    >
      <div className="import-help">
        <p>
          Savollarni <strong>.xlsx</strong> faylda tayyorlang va yuklang. Majburiy ustunlar: <code>text</code> (savol matni) va{' '}
          <code>correct</code> (to&apos;g&apos;ri variant harfi, masalan <code>B</code> yoki ko&apos;p javobli uchun <code>A,C</code>).
          Ixtiyoriy: <code>type</code>, <code>option_a</code> … <code>option_f</code>, <code>points</code>, <code>difficulty</code>,{' '}
          <code>has_formula</code>. Ball (<code>points</code>) kasr bo&apos;lishi mumkin (<code>0,9</code> yoki <code>0.9</code>): 0.1 dan 100 gacha, ko&apos;pi bilan 2 ta kasr belgi.
        </p>
        <p>Biror qatorda xato bo&apos;lsa, hech bir savol qo&apos;shilmaydi: avval xatolarni tuzatib, faylni qayta yuklang.</p>
        <Button variant="secondary" size="sm" icon={<FiDownload aria-hidden="true" />} onClick={downloadTemplate} loading={downloading}>
          Shablonni yuklab olish
        </Button>
      </div>

      <form id="import-form" onSubmit={submit} noValidate>
        <FileInput
          label="Excel fayl"
          accept={`.xlsx,${XLSX_MIME}`}
          value={file}
          onChange={pick}
          error={fileError}
          disabled={uploading}
          hint=".xlsx, 5 MB gacha"
        />
      </form>

      {problem && (
        <div className="import-problem" role="alert" ref={problemRef} tabIndex={-1}>
          <p className="import-problem__title">{problem.message}</p>
          {shownRows.length > 0 && (
            <>
              {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- skroll hududi klaviatura bilan fokuslanishi shart (axe: scrollable-region-focusable) */}
              <div className="import-problem__scroll" role="region" aria-label="Xato qatorlar" tabIndex={0}>
                <table className="import-errors">
                  <caption className="sr-only">Xato qatorlar ro&apos;yxati</caption>
                  <thead>
                    <tr>
                      <th scope="col">Qator</th>
                      <th scope="col">Xato</th>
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
                <p className="import-problem__more">… va yana {problem.rows.length - MAX_SHOWN_ROWS} ta xato qator.</p>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

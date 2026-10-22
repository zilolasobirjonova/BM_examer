import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiCheckCircle, FiDownload, FiFileText, FiInfo, FiUpload, FiX } from 'react-icons/fi';
import { bulkCreateStudents } from '../../api/users';
import { listClasses } from '../../api/classes';
import { downloadFile, saveBlob } from '../../api/download';
import { Button, ConfirmModal, CopyButton, DataTable, FileInput, Modal, RadioGroup, Select } from '../common';
import useAsync from '../../hooks/useAsync';
import { BULK_MAX_MB, BULK_MAX_ROWS, BULK_TEMPLATE_URL, accountsToCsv, accountsToTsv, validateBulkFile } from '../../utils/bulkStudents';
import { extractApiError, parseApiError } from '../../utils/extractApiError';
import { gradeOptions, parseGrade } from '../../utils/grades';
import './Users.css';

const GRADE_OPTIONS = gradeOptions('Belgilanmagan');
const NAME_ORDER_OPTIONS = [
  { value: 'last_first', label: 'Familiya Ism', description: 'Masalan: Karimov Azizbek' },
  { value: 'first_last', label: 'Ism Familiya', description: 'Masalan: Azizbek Karimov' },
];
const RESPONSE_OPTIONS = [
  {
    value: 'xlsx',
    label: 'Excel faylini yuklab olish (tavsiya)',
    description: "Login va vaqtinchalik parollar faylga yoziladi, ekranda ko'rsatilmaydi.",
  },
  {
    value: 'json',
    label: "Ekranda ko'rsatish",
    description: "Parollar jadvalda bir marta ko'rsatiladi; nusxalash yoki CSV sifatida saqlash mumkin.",
  },
];

export const CANCELLED_MESSAGE =
  "So'rov bekor qilindi. Eslatma: server ishni allaqachon boshlagan bo'lishi mumkin — qayta yuborishdan oldin ro'yxatni tekshiring (yaratilgan loginlar takror yaratilmaydi, xato beradi).";
export const TIMEOUT_MESSAGE =
  "Server 5 daqiqa ichida javob bermadi. Akkauntlar yaratilgan bo'lishi mumkin: ro'yxatni tekshiring, keyin (kerak bo'lsa) faylni qismlarga bo'lib qayta yuboring.";

const pad = (n) => String(n).padStart(2, '0');
const formatElapsed = (ms) => `${pad(Math.floor(ms / 60000))}:${pad(Math.floor(ms / 1000) % 60)}`;
const today = () => new Date().toISOString().slice(0, 10);

/**
 * "O'quvchilarni fayldan yaratish" (admin va o'qituvchi). `classId` berilsa (sinf tafsilotidan) sinf oldindan tanlangan;
 * aks holda ixtiyoriy sinf tanlovi (o'qituvchi — o'z sinflari, admin — hammasi). Bosqichlar: forma -> kutish (progress,
 * bekor qilish, double-submit yo'q) -> natija (json jadval | xlsx fayl | qatorma-qator xatolar).
 * Parollar faqat shu komponent state'ida: oyna yopilganda yo'qoladi, hech qayerga yozilmaydi.
 * `onDone()` — muvaffaqiyatda (yoki server ishni bajargan bo'lishi mumkin bo'lgan holatlarda) ro'yxatlarni yangilash uchun.
 */
export default function BulkStudentsModal({ classId = null, className = '', showOwner = false, onClose, onDone }) {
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
    { value: '', label: 'Sinfsiz (faqat akkaunt yaratish)' },
    ...(classes.data?.results ?? []).map((c) => ({ value: String(c.id), label: showOwner && c.owner_name ? `${c.name} (${c.owner_name})` : c.name })),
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
      toast.success(`Shablon yuklab olindi: ${name}`);
    } catch (err) {
      toast.error(extractApiError(err, "Shablonni yuklab bo'lmadi."));
    } finally {
      setTemplateBusy(false);
    }
  };

  const submit = async (e) => {
    e?.preventDefault();
    if (busyRef.current) return; // double-submit himoyasi
    if (!file) {
      setFileError('Avval .xlsx yoki .csv faylni tanlang.');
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
        setBanner({ tone: 'info', message: CANCELLED_MESSAGE });
        setPhase('form');
        onDone?.(); // server ishni bajargan bo'lishi mumkin: ro'yxat yangilansin
      } else if (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT') {
        setBanner({ tone: 'error', message: TIMEOUT_MESSAGE });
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
        So&apos;rovni bekor qilish
      </Button>
    );
  } else if (phase === 'json') {
    footer = (
      <>
        <Button variant="secondary" icon={<FiDownload aria-hidden="true" />} onClick={downloadCsv}>
          CSV yuklab olish
        </Button>
        <CopyButton
          text={accountsToTsv(result.accounts)}
          label="Hammasini nusxalash"
          ariaLabel="Barcha akkaunt ma'lumotlarini nusxalash"
          successMessage={`${result.accounts.length} ta akkaunt nusxalandi`}
          onCopied={() => setAcknowledged(true)}
        />
        <Button onClick={requestClose}>Yopish</Button>
      </>
    );
  } else if (phase === 'xlsx') {
    footer = (
      <>
        <Button variant="secondary" icon={<FiDownload aria-hidden="true" />} onClick={() => saveBlob(result.blob, result.name)}>
          Faylni qayta yuklab olish
        </Button>
        <Button onClick={requestClose}>Yopish</Button>
      </>
    );
  } else if (phase === 'errors') {
    footer = (
      <>
        <Button variant="secondary" onClick={backToForm}>
          Boshqa fayl tanlash
        </Button>
        <Button onClick={requestClose}>Yopish</Button>
      </>
    );
  } else {
    footer = (
      <>
        <Button variant="secondary" onClick={requestClose}>
          Bekor qilish
        </Button>
        <Button type="submit" form="bulk-students-form" icon={<FiUpload aria-hidden="true" />}>
          Yaratish
        </Button>
      </>
    );
  }

  const accountColumns = [
    { key: 'row', header: 'Qator', width: 70, render: (a) => a.row },
    { key: 'full_name', header: 'F.I.Sh.', className: 'wrap', render: (a) => a.full_name },
    { key: 'username', header: 'Login', render: (a) => <code>{a.username}</code> },
    { key: 'temporary_password', header: 'Vaqtinchalik parol', render: (a) => <code className="bulk__pass">{a.temporary_password}</code> },
  ];
  const errorColumns = [
    { key: 'row', header: 'Qator', width: 80, render: (r) => r.row },
    {
      key: 'errors',
      header: 'Xatolar',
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

  const title = phase === 'json' || phase === 'xlsx' ? 'Akkauntlar yaratildi' : phase === 'errors' ? 'Fayldagi xatolar' : "O'quvchilarni fayldan yaratish";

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
              label="Fayl (.xlsx yoki .csv)"
              accept=".xlsx,.csv"
              value={file}
              onChange={onFile}
              error={fileError || undefined}
              hint={`Birinchi qatorda sarlavha: full_name (majburiy) va username (ixtiyoriy; bo'sh bo'lsa avtomatik). ${BULK_MAX_MB} MB gacha, eng ko'pi ${BULK_MAX_ROWS} ta qator.`}
              clearLabel="Tanlangan faylni olib tashlash"
              data-autofocus
            />
            <Button variant="ghost" size="sm" icon={<FiFileText aria-hidden="true" />} onClick={downloadTemplate} loading={templateBusy}>
              Shablonni yuklab olish
            </Button>
          </div>

          {classId ? (
            <p className="bulk__class">
              Sinf: <strong>{className}</strong>. Yaratilgan o&apos;quvchilar shu sinfga qo&apos;shiladi.
            </p>
          ) : (
            <Select
              label="Sinfga qo'shish (ixtiyoriy)"
              value={pickedClass}
              onChange={setPickedClass}
              options={classOptions}
              disabled={classes.loading}
              hint={classes.error ? `Sinflar ro'yxatini yuklab bo'lmadi: ${classes.error.message}` : "Tanlansa, yaratilgan o'quvchilar shu sinfga qo'shiladi."}
            />
          )}

          <Select
            label="Sinf darajasi (hammasi uchun, ixtiyoriy)"
            value={gradeLevel}
            onChange={setGradeLevel}
            options={GRADE_OPTIONS}
            hint="Faylda `grade` ustuni (1-11) bo'lsa, qatordagi qiymat ustun turadi; bo'sh qatorlarga shu daraja qo'yiladi."
          />
          <p className="field__hint">
            Shablonda ixtiyoriy <code>english_level</code> va <code>russian_level</code> ustunlari ham bor (A1, A1+, A2, A2+, B1, B1+, B2, B2+, C1); bo&apos;sh qoldirsangiz daraja tanlanmagan bo&apos;ladi.
          </p>

          <RadioGroup
            legend="Ismlar fayldagi tartibi"
            options={NAME_ORDER_OPTIONS}
            value={nameOrder}
            onChange={setNameOrder}
            layout="inline"
            hint="To'liq ism ustunidagi (full_name) so'zlar tartibi."
          />
          <RadioGroup legend="Natija" options={RESPONSE_OPTIONS} value={response} onChange={setResponse} />

          <p className="users-note" role="note">
            <FiInfo aria-hidden="true" />
            <span>
              Har bir o&apos;quvchiga <strong>vaqtinchalik parol</strong> beriladi; u birinchi kirishda parolni almashtiradi. Faylda bitta xato bo&apos;lsa{' '}
              <strong>hech kim yaratilmaydi</strong> (xato qatorlar ko&apos;rsatiladi).
            </span>
          </p>
        </form>

        {phase !== 'form' && (
          <section ref={panelRef} tabIndex={-1} className="bulk__panel" aria-labelledby="bulk-panel-title">
            {phase === 'busy' && (
              <>
                <h3 id="bulk-panel-title" className="bulk__panel-title">
                  Akkauntlar yaratilmoqda…
                </h3>
                <p role="status">
                  Bu bir necha daqiqa olishi mumkin: 100 ta qatorga 1,5-2,5 daqiqagacha ketadi (parollar xavfsiz hash qilinadi). Sahifani yopmang va yangilamang.
                </p>
                <div className="bulk__bar" aria-hidden="true">
                  <span />
                </div>
                <p className="bulk__elapsed" aria-hidden="true">
                  O&apos;tgan vaqt: {formatElapsed(elapsed)}
                </p>
              </>
            )}

            {phase === 'json' && result && (
              <>
                <h3 id="bulk-panel-title" className="bulk__panel-title">
                  <FiCheckCircle aria-hidden="true" /> {result.created} ta o&apos;quvchi yaratildi
                </h3>
                {effectiveClass ? <p>{result.classAdded} ta o&apos;quvchi sinfga qo&apos;shildi.</p> : null}
                <p className="users-note users-note--warn" role="note">
                  <FiAlertTriangle aria-hidden="true" />
                  <span>
                    <strong>Parollar faqat bir marta ko&apos;rsatiladi.</strong> Oynani yopishdan oldin ularni nusxalab yoki CSV qilib saqlang.
                  </span>
                </p>
                <DataTable caption="Yaratilgan akkauntlar" columns={accountColumns} rows={result.accounts} getRowKey={(a) => `${a.row}:${a.username}`} />
              </>
            )}

            {phase === 'xlsx' && result && (
              <>
                <h3 id="bulk-panel-title" className="bulk__panel-title">
                  <FiCheckCircle aria-hidden="true" /> {result.created != null ? `${result.created} ta o'quvchi yaratildi` : 'Akkauntlar yaratildi'}
                </h3>
                <p>
                  Excel fayl yuklab olindi: <strong>{result.name}</strong>.
                </p>
                <p className="users-note users-note--warn" role="note">
                  <FiAlertTriangle aria-hidden="true" />
                  <span>
                    Faylda har bir o&apos;quvchining <strong>logini va vaqtinchalik paroli</strong> bor. Serverda parollar saqlanmaydi: faylni xavfsiz joyda saqlang va
                    o&apos;quvchilarga uzatgach o&apos;chiring. Yuklash boshlanmagan bo&apos;lsa, &quot;Faylni qayta yuklab olish&quot; tugmasini bosing.
                  </span>
                </p>
              </>
            )}

            {phase === 'errors' && result && (
              <>
                <h3 id="bulk-panel-title" className="bulk__panel-title">
                  <FiAlertTriangle aria-hidden="true" /> {result.errors.length} ta qatorda xato — hech kim yaratilmadi
                </h3>
                <p role="alert">Faylni tuzatib, qayta yuklang. Bitta xato qator bo&apos;lsa ham akkauntlar yaratilmaydi (import atomik).</p>
                <DataTable caption="Fayldagi xato qatorlar" columns={errorColumns} rows={result.errors} getRowKey={(r) => r.row} />
              </>
            )}
          </section>
        )}
      </Modal>

      <ConfirmModal
        open={confirmClose}
        title="Parollarni saqlab oldingizmi?"
        confirmLabel="Ha, yopish"
        cancelLabel="Yo'q, qaytish"
        danger
        onConfirm={async () => {
          setConfirmClose(false);
          onClose();
        }}
        onCancel={() => setConfirmClose(false)}
      >
        <p>Oynani yopgach vaqtinchalik parollarni qayta ko&apos;ra olmaysiz. Avval &quot;Hammasini nusxalash&quot; yoki &quot;CSV yuklab olish&quot; tugmasidan foydalaning.</p>
      </ConfirmModal>
    </>
  );
}

import { useEffect, useId, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiChevronDown, FiDownload, FiFileText, FiGrid } from 'react-icons/fi';
import { exportUrl } from '../../api/questions';
import { downloadFile } from '../../api/download';
import { Button } from '../../components/common';
import { useT } from '../../i18n';
import { errorWithHint } from '../../utils/extractApiError';

const FORMATS = [
  { value: 'xlsx', label: 'Excel (.xlsx)', icon: FiGrid },
  { value: 'docx', label: 'Word (.docx)', icon: FiFileText },
];

/**
 * "Eksport" menyusi (disclosure naqshi, ARIA menu emas): aria-expanded + aria-controls, Esc yopadi va fokusni tugmaga
 * qaytaradi, tashqariga bosish/Tab yopadi. Draft bo'lmagan testda ham eksport mumkin.
 */
export default function ExportMenu({ test }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onFocusIn = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [open]);

  const run = async (format) => {
    if (busy) return;
    setBusy(format);
    try {
      const name = await downloadFile(exportUrl(test.id), { params: { format }, fallbackName: `${test.test_code}_questions.${format}` });
      toast.success(t('teacher.export.downloaded', { name }));
      setOpen(false);
      triggerRef.current?.focus();
    } catch (err) {
      toast.error(t('teacher.export.failed', { error: errorWithHint(err) }));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="export-menu" ref={rootRef}>
      <Button
        ref={triggerRef}
        variant="secondary"
        icon={<FiDownload aria-hidden="true" />}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={menuId}
      >
        {t('teacher.export.button')}
        <FiChevronDown aria-hidden="true" />
      </Button>
      {open && (
        <ul id={menuId} className="export-menu__list">
          {FORMATS.map(({ value, label, icon: Icon }) => (
            <li key={value}>
              <button type="button" className="export-menu__item" onClick={() => run(value)} disabled={Boolean(busy)} aria-busy={busy === value || undefined}>
                <Icon aria-hidden="true" />
                <span>{busy === value ? t('teacher.export.preparing') : label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

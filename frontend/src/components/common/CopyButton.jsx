import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiCheck, FiCopy } from 'react-icons/fi';
import { copyText } from '../../utils/clipboard';
import Button from './Button';
import { useT } from '../../i18n';

const RESET_MS = 2000;

/**
 * Matnni nusxalaydi (navigator.clipboard, zaxira: textarea + execCommand). Natija: tugma yorlig'i qisqa vaqtga
 * "Nusxalandi" bo'ladi, `aria-live` hududi e'lon qiladi, toast chiqadi. Xatoda toast bilan qo'lda nusxalash tavsiya etiladi.
 */
export default function CopyButton({
  text,
  label,
  copiedLabel,
  successMessage,
  failMessage,
  ariaLabel,
  variant = 'secondary',
  size = 'md',
  iconOnly = false,
  className = '',
  onCopied,
}) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const labelText = label ?? t('common.copy');
  const copiedText = copiedLabel ?? t('common.copied');
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onClick = async () => {
    const ok = await copyText(text);
    if (ok) {
      onCopied?.();
      toast.success(successMessage ?? t('common.copied'));
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), RESET_MS);
    } else {
      toast.error(failMessage ?? t('common.copyFailed'));
    }
  };

  const shown = copied ? copiedText : labelText;
  return (
    <>
      <Button
        variant={variant}
        size={size}
        className={className}
        onClick={onClick}
        icon={copied ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}
        aria-label={ariaLabel || (iconOnly ? shown : undefined)}
      >
        {iconOnly ? null : shown}
      </Button>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? copiedText : ''}
      </span>
    </>
  );
}

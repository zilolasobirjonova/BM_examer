import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiCheck, FiCopy } from 'react-icons/fi';
import { copyText } from '../../utils/clipboard';
import Button from './Button';

const RESET_MS = 2000;

/**
 * Matnni nusxalaydi (navigator.clipboard, zaxira: textarea + execCommand). Natija: tugma yorlig'i qisqa vaqtga
 * "Nusxalandi" bo'ladi, `aria-live` hududi e'lon qiladi, toast chiqadi. Xatoda toast bilan qo'lda nusxalash tavsiya etiladi.
 */
export default function CopyButton({
  text,
  label = 'Nusxalash',
  copiedLabel = 'Nusxalandi',
  successMessage = 'Nusxalandi',
  failMessage = "Nusxalab bo'lmadi. Matnni qo'lda belgilab nusxalang.",
  ariaLabel,
  variant = 'secondary',
  size = 'md',
  iconOnly = false,
  className = '',
  onCopied,
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onClick = async () => {
    const ok = await copyText(text);
    if (ok) {
      onCopied?.();
      toast.success(successMessage);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), RESET_MS);
    } else {
      toast.error(failMessage);
    }
  };

  const shown = copied ? copiedLabel : label;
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
        {copied ? copiedLabel : ''}
      </span>
    </>
  );
}

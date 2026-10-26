import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiAward } from 'react-icons/fi';
import { downloadCertificate } from '../../api/certificates';
import Button from '../common/Button';
import { certificateErrorMessage } from '../../utils/certificateErrors';
import { useT } from '../../i18n';

/**
 * "Sertifikatni yuklab olish": PDF (blob) JWT bilan so'raladi va brauzer orqali saqlanadi (api/download.js).
 * Yuklanayotganda tugma `loading` (qayta bosishdan himoya), xato — toast (role=alert). `testTitle` — ro'yxatda har qator tugmasi
 * ekran o'quvchi uchun farqlansin (aria-label).
 */
export default function CertificateButton({ attemptId, testTitle = '', variant = 'secondary', size = 'md', label, className = '' }) {
  const t = useT();
  const text = label ?? t('results.certificate.download');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const onClick = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const name = await downloadCertificate(attemptId);
      toast.success(t('results.certificate.downloaded', { name }), { id: `certificate-${attemptId}` });
    } catch (err) {
      toast.error(certificateErrorMessage(err), { id: `certificate-${attemptId}` });
    } finally {
      busyRef.current = false;
      if (aliveRef.current) setBusy(false);
    }
  };

  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      icon={<FiAward aria-hidden="true" />}
      loading={busy}
      onClick={onClick}
      aria-label={testTitle ? `${text}: ${testTitle}` : undefined}
    >
      {text}
    </Button>
  );
}

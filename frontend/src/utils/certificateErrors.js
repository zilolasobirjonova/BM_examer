import { translate } from '../i18n/core';
import { CODE_HINTS, parseApiError } from './extractApiError';

/** Sertifikat yuklash xatosi matni: backend xabari + kod bo'yicha maslahat; kodsiz 404 — "sertifikat topilmadi". */
export function certificateErrorMessage(err) {
  const parsed = parseApiError(err, translate('results.certificate.downloadFailed'));
  if (parsed.status === 404 && !parsed.code) return translate('errors.certificateNotFound', { hint: CODE_HINTS.certificate_not_found });
  return parsed.hint ? `${parsed.message} ${parsed.hint}` : parsed.message;
}

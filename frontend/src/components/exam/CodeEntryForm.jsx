import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { getTestByCode } from '../../api/studentTests';
import { parseApiError } from '../../utils/extractApiError';
import { bodyToCode, validateCodeBody } from '../../utils/testCode';
import { classTestNotFound } from '../../utils/classes';
import { useT } from '../../i18n';
import Button from '../common/Button';
import CodeInput from './CodeInput';
import './Exam.css';

/**
 * "Kod bilan kirish": kod -> GET /tests/by-code/{code}/ -> /student/tests/:id. Enter yuboradi (forma submit).
 * 404 (yo'q, draft, yakunlangan, begona sinf yoki mos kelmagan sinf darajasi) -> backend matni ("Bunday kodli faol test topilmadi yoki u sizning
 * sinfingiz/sinf darajangiz uchun emas.").
 */
export default function CodeEntryForm({ compact = false }) {
  const t = useT();
  const navigate = useNavigate();
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const busyRef = useRef(false);

  useEffect(() => () => abortRef.current?.abort(), []);

  const submit = async (e) => {
    e.preventDefault();
    if (busyRef.current) return;
    const problem = validateCodeBody(body);
    if (problem) {
      setError(problem);
      inputRef.current?.focus();
      return;
    }
    setError('');
    busyRef.current = true;
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const test = await getTestByCode(bodyToCode(body), { signal: controller.signal });
      navigate(`/student/tests/${test.id}`);
    } catch (err) {
      if (controller.signal.aborted) return;
      const parsed = parseApiError(err);
      // 404: backend matni (sinf/sinf darajasi haqida) ko'rsatiladi; bo'sh/boshqa shakl bo'lsa — zaxira matn.
      setError(parsed.status === 404 ? (parsed.code === 'not_found' && parsed.message) || classTestNotFound() : parsed.message);
      inputRef.current?.focus();
    } finally {
      busyRef.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  return (
    <form className={`code-form ${compact ? 'code-form--compact' : ''}`} onSubmit={submit} noValidate>
      <CodeInput
        ref={inputRef}
        value={body}
        onChange={(v) => {
          setBody(v);
          if (error) setError('');
        }}
        error={error}
        disabled={busy}
      />
      <Button type="submit" loading={busy} icon={<FiArrowRight aria-hidden="true" />} className="code-form__submit">
        {t('exam.code.submit')}
      </Button>
    </form>
  );
}

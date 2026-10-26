import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiAlertCircle, FiCheckCircle, FiSearch } from 'react-icons/fi';
import { isPlausibleCertificateCode, normalizeCertificateCode, verifyCertificate } from '../../api/certificates';
import { Button, ErrorState, Input, Skeleton } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useMetaDescription from '../../hooks/useMetaDescription';
import { formatDate } from '../../utils/formatDate';
import { formatScore } from '../../utils/formatScore';
import { formatPercent } from '../../utils/labels';

export const CODE_FORMAT_ERROR = 'Sertifikat kodi 6–12 ta harf va raqamdan iborat bo‘lishi kerak (masalan, ABCDE-FGHJK).';

/** Kod kiritish formasi. Yuborilganda kod kanonik ko'rinishga keltiriladi va `/verify/:code` ga o'tiladi. */
function CodeForm({ initial = '', focusOnMount = false }) {
  const navigate = useNavigate();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (focusOnMount) inputRef.current?.focus();
  }, [focusOnMount]);

  const onSubmit = (e) => {
    e.preventDefault();
    const code = normalizeCertificateCode(value);
    if (!isPlausibleCertificateCode(code)) {
      setError(CODE_FORMAT_ERROR);
      inputRef.current?.focus();
      return;
    }
    setError('');
    navigate(`/verify/${code}`);
  };

  return (
    <form className="verify-form" onSubmit={onSubmit} noValidate>
      <Input
        ref={inputRef}
        label="Sertifikat kodi"
        name="certificate-code"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (error) setError('');
        }}
        error={error}
        hint="Sertifikat pastidagi kodni kiriting. Katta-kichik harf va chiziqchaning farqi yo‘q."
        placeholder="ABCDE-FGHJK"
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={32}
      />
      <Button type="submit" variant="primary" icon={<FiSearch aria-hidden="true" />}>
        Tekshirish
      </Button>
    </form>
  );
}

function ValidResult({ data }) {
  const rows = [
    ['O‘quvchi', data.student_name],
    ['Test', data.test_title],
    data.subject ? ['Fan', data.subject] : null,
    ['Ball', data.max_score != null ? formatScore(data.score, data.max_score) : formatScore(data.score)],
    data.percentage != null ? ['Natija', formatPercent(data.percentage)] : null,
    data.degree ? ['Daraja', data.degree] : null,
    data.issued_at ? ['Berilgan sana', formatDate(data.issued_at)] : null,
  ].filter(Boolean);
  return (
    <section className="verify-result verify-result--valid card" aria-labelledby="verify-result-title">
      <h2 id="verify-result-title" className="verify-result__title">
        <FiCheckCircle aria-hidden="true" /> Sertifikat haqiqiy
      </h2>
      <dl className="verify-facts">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function InvalidResult({ message }) {
  return (
    <section className="verify-result verify-result--invalid card" aria-labelledby="verify-result-title">
      <h2 id="verify-result-title" className="verify-result__title">
        <FiAlertCircle aria-hidden="true" /> Bunday sertifikat topilmadi
      </h2>
      <p>{message}</p>
    </section>
  );
}

/** `/verify/:code` natijasi: so'rov faqat kod yaroqli ko'rinishda bo'lsa yuboriladi. */
function VerifyResult({ code }) {
  const plausible = isPlausibleCertificateCode(code);
  const { data, error, loading, reload } = useAsync((signal) => (plausible ? verifyCertificate(code, { signal }) : Promise.resolve(null)), code);

  if (!plausible) return <InvalidResult message={CODE_FORMAT_ERROR} />;
  if (loading) {
    return (
      <div className="card verify-result" role="status" aria-busy="true">
        <span className="sr-only">Sertifikat tekshirilmoqda…</span>
        <Skeleton width="55%" height={26} />
        <Skeleton height={16} style={{ marginTop: 14 }} />
        <Skeleton height={16} width="80%" style={{ marginTop: 8 }} />
      </div>
    );
  }
  if (error) return <ErrorState title="Tekshirib bo‘lmadi" message={error.message} onRetry={reload} />;
  if (data?.valid) return <ValidResult data={data} />;
  return <InvalidResult message="Kodni tekshirib qayta kiriting. Kod sertifikat pastida yozilgan; harflarni (masalan, O va 0) adashtirmang." />;
}

/** `/verify` va `/verify/:code`: ommaviy sertifikat tekshiruvi (autentifikatsiya talab qilinmaydi). */
export default function VerifyCertificate() {
  const { code: rawCode } = useParams();
  const code = rawCode == null ? '' : normalizeCertificateCode(rawCode);
  useDocumentTitle('Sertifikatni tekshirish');
  useMetaDescription("Sertifikat kodini kiriting va uning haqiqiyligini tekshiring: o'quvchi ismi, test va ball ko'rsatiladi.");

  return (
    <article className="pub-article verify-page">
      <header className="pub-article__head card card--accent">
        <h1 className="pub-article__title">Sertifikatni tekshirish</h1>
        <p className="pub-article__lead">Sertifikat kodini kiriting — haqiqiy bo‘lsa, o‘quvchi ismi, test va ball ko‘rsatiladi. Tizimga kirish shart emas.</p>
      </header>

      <div className="card verify-card">
        <CodeForm key={code} initial={code ? `${code.slice(0, 5)}${code.length > 5 ? '-' : ''}${code.slice(5)}` : ''} focusOnMount={!code} />
      </div>

      {code && (
        <div className="verify-output" aria-live="polite">
          <VerifyResult code={code} />
        </div>
      )}

      <p className="pub-section__more">
        <Link to="/guide">Yo&apos;riqnoma</Link> · <Link to="/about">Biz haqimizda</Link>
      </p>
    </article>
  );
}

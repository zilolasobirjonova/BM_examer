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
import { useT } from '../../i18n';

/** Kod kiritish formasi. Yuborilganda kod kanonik ko'rinishga keltiriladi va `/verify/:code` ga o'tiladi. */
function CodeForm({ initial = '', focusOnMount = false }) {
  const t = useT();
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
      setError(t('public.verify.codeFormatError'));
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
        label={t('public.verify.codeLabel')}
        name="certificate-code"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (error) setError('');
        }}
        error={error}
        hint={t('public.verify.codeHint')}
        placeholder="ABCDE-FGHJK"
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={32}
      />
      <Button type="submit" variant="primary" icon={<FiSearch aria-hidden="true" />}>
        {t('public.verify.submit')}
      </Button>
    </form>
  );
}

function ValidResult({ data }) {
  const t = useT();
  const classFirst = data.type === 'class_first';
  const subjects = classFirst && Array.isArray(data.subjects) ? data.subjects : [];
  const rows = classFirst
    ? [
        [t('public.verify.facts.student'), data.student_name],
        [t('public.verify.facts.class'), data.class_name],
        data.title ? [t('public.verify.facts.tableTitle'), data.title] : null,
        [t('public.verify.facts.place'), t('public.verify.placeValue', { rank: data.rank ?? 1 })],
        [t('public.verify.facts.score'), data.max_score != null ? formatScore(data.score, data.max_score) : formatScore(data.score)],
        data.percentage != null ? [t('public.verify.facts.result'), formatPercent(data.percentage)] : null,
        data.issued_at ? [t('public.verify.facts.issued'), formatDate(data.issued_at)] : null,
      ].filter(Boolean)
    : [
        [t('public.verify.facts.student'), data.student_name],
        [t('public.verify.facts.test'), data.test_title],
        data.subject ? [t('public.verify.facts.subject'), data.subject] : null,
        [t('public.verify.facts.score'), data.max_score != null ? formatScore(data.score, data.max_score) : formatScore(data.score)],
        data.percentage != null ? [t('public.verify.facts.result'), formatPercent(data.percentage)] : null,
        data.degree ? [t('public.verify.facts.degree'), data.degree] : null,
        data.issued_at ? [t('public.verify.facts.issued'), formatDate(data.issued_at)] : null,
      ].filter(Boolean);
  return (
    <section className="verify-result verify-result--valid card" aria-labelledby="verify-result-title">
      <h2 id="verify-result-title" className="verify-result__title">
        <FiCheckCircle aria-hidden="true" /> {t('public.verify.validTitle')}
      </h2>
      {classFirst && <p>{t('public.verify.classFirstType')}</p>}
      <dl className="verify-facts">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
        {subjects.length > 0 && (
          <div>
            <dt>{t('public.verify.facts.subjects')}</dt>
            <dd>
              <ul className="verify-subjects">
                {subjects.map((x, i) => (
                  <li key={`${x.subject}-${i}`}>
                    {x.subject}: {formatScore(x.score, x.max_points)}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function InvalidResult({ message }) {
  const t = useT();
  return (
    <section className="verify-result verify-result--invalid card" aria-labelledby="verify-result-title">
      <h2 id="verify-result-title" className="verify-result__title">
        <FiAlertCircle aria-hidden="true" /> {t('public.verify.invalidTitle')}
      </h2>
      <p>{message}</p>
    </section>
  );
}

/** `/verify/:code` natijasi: so'rov faqat kod yaroqli ko'rinishda bo'lsa yuboriladi. */
function VerifyResult({ code }) {
  const t = useT();
  const plausible = isPlausibleCertificateCode(code);
  const { data, error, loading, reload } = useAsync((signal) => (plausible ? verifyCertificate(code, { signal }) : Promise.resolve(null)), code);

  if (!plausible) return <InvalidResult message={t('public.verify.codeFormatError')} />;
  if (loading) {
    return (
      <div className="card verify-result" role="status" aria-busy="true">
        <span className="sr-only">{t('public.verify.checking')}</span>
        <Skeleton width="55%" height={26} />
        <Skeleton height={16} style={{ marginTop: 14 }} />
        <Skeleton height={16} width="80%" style={{ marginTop: 8 }} />
      </div>
    );
  }
  if (error) return <ErrorState title={t('public.verify.failedTitle')} message={error.message} onRetry={reload} />;
  if (data?.valid) return <ValidResult data={data} />;
  return <InvalidResult message={t('public.verify.invalidHelp')} />;
}

/** `/verify` va `/verify/:code`: ommaviy sertifikat tekshiruvi (autentifikatsiya talab qilinmaydi). */
export default function VerifyCertificate() {
  const { code: rawCode } = useParams();
  const code = rawCode == null ? '' : normalizeCertificateCode(rawCode);
  const t = useT();
  useDocumentTitle(t('public.verify.docTitle'));
  useMetaDescription(t('public.verify.description'));

  return (
    <article className="pub-article verify-page">
      <header className="pub-article__head card card--accent">
        <h1 className="pub-article__title">{t('public.verify.title')}</h1>
        <p className="pub-article__lead">{t('public.verify.lead')}</p>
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
        <Link to="/guide">{t('public.linkGuide')}</Link> · <Link to="/about">{t('public.linkAbout')}</Link>
      </p>
    </article>
  );
}

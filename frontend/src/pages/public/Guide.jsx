import { Link } from 'react-router-dom';
import ContactBlock from '../../components/public/ContactBlock';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useMetaDescription from '../../hooks/useMetaDescription';
import { APP_NAME } from '../../utils/brand';
import { useI18n } from '../../i18n';

// Bo'lim id'lari (anchor) va tarjima kalitlari `public.guide.*` (uz/ru/en).
const SECTIONS = ['student', 'teacher', 'admin', 'rules', 'tech'];

function Steps({ ordered, prefix, count, letter, params, tx }) {
  const items = Array.from({ length: count }, (_, i) => (
    <li key={i}>{tx(`public.guide.${prefix}.${letter}${i + 1}`, params)}</li>
  ));
  return ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
}

export default function Guide() {
  const { t, tx } = useI18n();
  useDocumentTitle(t('public.guide.docTitle'));
  useMetaDescription(t('public.guide.description', { app: APP_NAME }));

  const params = {
    register: <Link to="/register">{t('public.guide.link.register')}</Link>,
    login: <Link to="/login">{t('public.guide.link.login')}</Link>,
    verify: <Link to="/verify">{t('public.guide.link.verify')}</Link>,
    math: <code>$...$</code>,
  };

  return (
    <article className="pub-article">
      <header className="pub-article__head card card--accent">
        <h1 className="pub-article__title">{t('public.guide.title')}</h1>
        <p className="pub-article__lead">{t('public.guide.lead')}</p>
        <nav className="guide-toc" aria-label={t('public.guide.tocLabel')}>
          <ul>
            {SECTIONS.map((s) => (
              <li key={s}>
                <a href={`#guide-${s}`}>{t(`public.guide.toc.${s}`)}</a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <section className="pub-section" id="guide-student" aria-labelledby="guide-student-title">
        <h2 id="guide-student-title" className="pub-section__title">
          {t('public.guide.studentTitle')}
        </h2>
        <div className="card pub-prose">
          <Steps ordered prefix="student" count={6} letter="s" params={params} tx={tx} />
        </div>
      </section>

      <section className="pub-section" id="guide-teacher" aria-labelledby="guide-teacher-title">
        <h2 id="guide-teacher-title" className="pub-section__title">
          {t('public.guide.teacherTitle')}
        </h2>
        <div className="card pub-prose">
          <Steps ordered prefix="teacher" count={7} letter="s" params={params} tx={tx} />
        </div>
      </section>

      <section className="pub-section" id="guide-admin" aria-labelledby="guide-admin-title">
        <h2 id="guide-admin-title" className="pub-section__title">
          {t('public.guide.adminTitle')}
        </h2>
        <div className="card pub-prose">
          <Steps ordered prefix="admin" count={4} letter="s" params={params} tx={tx} />
        </div>
      </section>

      <section className="pub-section" id="guide-rules" aria-labelledby="guide-rules-title">
        <h2 id="guide-rules-title" className="pub-section__title">
          {t('public.guide.rulesTitle')}
        </h2>
        <div className="card pub-prose">
          <Steps prefix="rules" count={6} letter="r" params={params} tx={tx} />
        </div>
      </section>

      <section className="pub-section" id="guide-tech" aria-labelledby="guide-tech-title">
        <h2 id="guide-tech-title" className="pub-section__title">
          {t('public.guide.techTitle')}
        </h2>
        <div className="card pub-prose">
          <Steps prefix="tech" count={5} letter="t" params={params} tx={tx} />
        </div>
      </section>

      <ContactBlock />
    </article>
  );
}

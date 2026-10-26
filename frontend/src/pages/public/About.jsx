import { Link } from 'react-router-dom';
import ContactBlock from '../../components/public/ContactBlock';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useMetaDescription from '../../hooks/useMetaDescription';
import { APP_NAME } from '../../utils/brand';
import { useI18n } from '../../i18n';

/** "Biz haqimizda": umumiy matn. Hech qanday statistika/raqam O'YLAB TOPILMAGAN. Matnlar: `public.about.*` (uz/ru/en). */
export default function About() {
  const { t, tx } = useI18n();
  useDocumentTitle(t('public.about.docTitle'));
  useMetaDescription(t('public.about.description', { app: APP_NAME }));

  return (
    <article className="pub-article">
      <header className="pub-article__head card card--accent">
        <h1 className="pub-article__title">{t('public.about.title')}</h1>
        <p className="pub-article__lead">{t('public.about.lead', { app: APP_NAME })}</p>
      </header>

      <section className="pub-section" aria-labelledby="about-goal">
        <h2 id="about-goal" className="pub-section__title">
          {t('public.about.goalTitle')}
        </h2>
        <div className="card pub-prose">
          <p>{t('public.about.goal')}</p>
        </div>
      </section>

      <section className="pub-section" aria-labelledby="about-who">
        <h2 id="about-who" className="pub-section__title">
          {t('public.about.whoTitle')}
        </h2>
        <ul className="pub-cards">
          {['students', 'teachers', 'admin'].map((key) => (
            <li key={key} className="card">
              <h3>{t(`public.about.who.${key}.title`)}</h3>
              <p>{t(`public.about.who.${key}.text`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="pub-section" aria-labelledby="about-how">
        <h2 id="about-how" className="pub-section__title">
          {t('public.about.howTitle')}
        </h2>
        <div className="card pub-prose">
          <ol>
            <li>{t('public.about.how.s1')}</li>
            <li>{t('public.about.how.s2')}</li>
            <li>{t('public.about.how.s3')}</li>
            <li>{tx('public.about.how.s4', { verify: <Link to="/verify">{t('public.about.how.verifyLink')}</Link> })}</li>
          </ol>
          <p>{tx('public.about.details', { guide: <Link to="/guide">{t('public.linkGuide')}</Link> })}</p>
        </div>
      </section>

      <ContactBlock />
    </article>
  );
}

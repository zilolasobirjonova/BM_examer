import useDocumentTitle from '../../hooks/useDocumentTitle';
import useMetaDescription from '../../hooks/useMetaDescription';
import { APP_NAME } from '../../utils/brand';
import ContactBlock from '../../components/public/ContactBlock';
import { useI18n } from '../../i18n';

const SECTION_KEYS = ['s1', 's2', 's3', 's4', 's5', 's6'];

/** Huquqiy sahifa (maxfiylik / shartlar) uchun umumiy shablon. Matnlar: `public.legal.{doc}.*` (uz/ru/en). */
export default function LegalPage({ doc }) {
  const { t } = useI18n();
  const base = `public.legal.${doc}`;
  useDocumentTitle(t(`${base}.docTitle`));
  useMetaDescription(t(`${base}.description`, { app: APP_NAME }));

  return (
    <article className="pub-article">
      <header className="pub-article__head card card--accent">
        <h1 className="pub-article__title">{t(`${base}.title`)}</h1>
        <p className="pub-article__lead">{t(`${base}.lead`, { app: APP_NAME })}</p>
      </header>

      {SECTION_KEYS.map((key) => (
        <section key={key} className="pub-section" aria-labelledby={`${doc}-${key}`}>
          <h2 id={`${doc}-${key}`} className="pub-section__title">
            {t(`${base}.sections.${key}.title`)}
          </h2>
          <div className="card pub-prose">
            <p>{t(`${base}.sections.${key}.text`)}</p>
          </div>
        </section>
      ))}

      <ContactBlock />
    </article>
  );
}

import { Link } from 'react-router-dom';
import { FiAward, FiBookOpen, FiCheckCircle, FiClock, FiLayers, FiMaximize, FiRepeat, FiSearch, FiUsers } from 'react-icons/fi';
import ContactBlock from '../../components/public/ContactBlock';
import Floral from '../../components/common/Floral';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useMetaDescription from '../../hooks/useMetaDescription';
import { APP_NAME } from '../../utils/brand';
import { useI18n } from '../../i18n';

// Matnlar: tarjima kalitlari `public.landing.*` (uz/ru/en). Bu yerda faqat ikonka va kalit nomlari.
const FEATURES = [
  { Icon: FiBookOpen, key: 'math' },
  { Icon: FiLayers, key: 'language' },
  { Icon: FiAward, key: 'certificate' },
  { Icon: FiUsers, key: 'teachers' },
];

const STEPS = ['register', 'choose', 'result'];

const RULES = [
  { Icon: FiMaximize, key: 'fullscreen' },
  { Icon: FiRepeat, key: 'leave' },
  { Icon: FiClock, key: 'time' },
  { Icon: FiCheckCircle, key: 'attempts' },
];

export default function Landing() {
  const { t, tx } = useI18n();
  const title = t('public.landing.title');
  useDocumentTitle(title);
  useMetaDescription(t('public.landing.description', { app: APP_NAME }));

  return (
    <>
      <section className="hero card card--accent" aria-labelledby="hero-title">
        <Floral name="rose" className="hero__floral hero__floral--rose floral--sway" />
        <Floral name="daisy" className="hero__floral hero__floral--daisy floral--sway" />
        <div className="hero__body">
          <h1 id="hero-title" className="hero__title">
            {APP_NAME}
          </h1>
          <p className="hero__lead">{title}</p>
          <p className="hero__text">{t('public.landing.heroText')}</p>
          <div className="hero__actions">
            <Link to="/login" className="btn btn--primary btn--lg">
              <span className="btn__label">{t('public.landing.login')}</span>
            </Link>
            <Link to="/register" className="btn btn--secondary btn--lg">
              <span className="btn__label">{t('public.landing.register')}</span>
            </Link>
          </div>
          <p className="hero__verify">
            <Link to="/verify">
              <FiSearch aria-hidden="true" /> {t('public.landing.verify')}
            </Link>
          </p>
        </div>
      </section>

      <section className="pub-section" aria-labelledby="features-title">
        <h2 id="features-title" className="pub-section__title">
          {t('public.landing.featuresTitle')}
        </h2>
        <ul className="feature-grid">
          {FEATURES.map(({ Icon, key }) => (
            <li key={key} className="feature card">
              <span className="feature__icon" aria-hidden="true">
                <Icon />
              </span>
              <h3 className="feature__title">{t(`public.landing.features.${key}.title`)}</h3>
              <p className="feature__text">{t(`public.landing.features.${key}.text`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="pub-section" aria-labelledby="how-title">
        <h2 id="how-title" className="pub-section__title">
          {t('public.landing.howTitle')}
        </h2>
        <ol className="steps">
          {STEPS.map((key, i) => (
            <li key={key} className="step card">
              <span className="step__num" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h3 className="step__title">{t(`public.landing.steps.${key}.title`)}</h3>
                <p className="step__text">{t(`public.landing.steps.${key}.text`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="pub-section" aria-labelledby="rules-title">
        <h2 id="rules-title" className="pub-section__title">
          {t('public.landing.rulesTitle')}
        </h2>
        <ul className="rules card">
          {RULES.map(({ Icon, key }) => (
            <li key={key} className="rule">
              <span className="rule__icon" aria-hidden="true">
                <Icon />
              </span>
              <span>{t(`public.landing.rules.${key}`)}</span>
            </li>
          ))}
        </ul>
        <p className="pub-section__more">
          {tx('public.landing.more', {
            guide: <Link to="/guide">{t('public.linkGuide')}</Link>,
            about: <Link to="/about">{t('public.linkAbout')}</Link>,
          })}
        </p>
      </section>

      <ContactBlock />
    </>
  );
}

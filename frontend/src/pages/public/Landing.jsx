import { Link } from 'react-router-dom';
import { FiAward, FiBookOpen, FiCheckCircle, FiClock, FiLayers, FiMaximize, FiRepeat, FiSearch, FiUsers } from 'react-icons/fi';
import ContactBlock from '../../components/public/ContactBlock';
import Floral from '../../components/common/Floral';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useMetaDescription from '../../hooks/useMetaDescription';
import { APP_NAME } from '../../utils/brand';

export const LANDING_TITLE = 'Olimpiada va testlarni onlayn yeching';
export const LANDING_DESCRIPTION = `${APP_NAME} — olimpiada va testlarni onlayn yeching: matematika (1–11-sinf), ingliz va rus tili (A1–C1). Natija avtomatik hisoblanadi, sertifikat PDF ko'rinishida beriladi.`;

const FEATURES = [
  {
    Icon: FiBookOpen,
    title: 'Matematika olimpiadalari',
    text: "1–11-sinf o'quvchilari uchun matematika olimpiada testlari: har bir test sinf darajasi belgisi bilan ko'rsatiladi.",
  },
  {
    Icon: FiLayers,
    title: 'Ingliz va rus tili',
    text: "Til testlari A1 dan C1 gacha daraja belgisi bilan. Daraja belgisi va filtri kerakli testni tez topishga yordam beradi.",
  },
  {
    Icon: FiAward,
    title: 'Avtomatik natija va sertifikat',
    text: "Test yakunlanishi bilan ball hisoblanadi. Natijalar ochilgach sertifikatni PDF sifatida yuklab olasiz; uni kod orqali ommaviy tekshirish mumkin.",
  },
  {
    Icon: FiUsers,
    title: "O'qituvchilar uchun",
    text: "Sinflar yarating, testlarni sinflarga tayinlang, natijalar jadvali va savollar tahlilini ko'ring, hisobotni PDF yoki Excel'ga yuklang.",
  },
];

const STEPS = [
  { title: "Ro'yxatdan o'ting", text: "Login va parol bilan hisob yarating (o'quvchi sifatida). Kirgach shaxsiy panel ochiladi." },
  { title: 'Testni tanlang yoki kod kiriting', text: "Ro'yxatdan testni tanlang yoki o'qituvchi bergan test kodini (BM-XXXXXX) kiriting va boshlang." },
  { title: 'Natija va sertifikat', text: "Test yakunlanishi bilan ball va foizni ko'rasiz. Natijalar ochilgach sertifikatni yuklab olasiz." },
];

const RULES = [
  { Icon: FiMaximize, text: "Test to'liq ekranda yechilishi talab qilinishi mumkin. Qo'llab-quvvatlamaydigan qurilmalarda (masalan, iPhone) bu talab qo'llanmaydi." },
  { Icon: FiRepeat, text: "Boshqa oyna yoki ilovaga o'tish qayd etiladi. Oynadan ikkinchi marta chiqilsa, test avtomatik yakunlanadi." },
  { Icon: FiClock, text: "Vaqt server soati bo'yicha hisoblanadi va tugagach javoblaringiz avtomatik topshiriladi. Javoblar yechish davomida saqlanib boriladi." },
  { Icon: FiCheckCircle, text: "Odatda test bitta urinish bilan yechiladi; urinishlar soni har bir testda ko'rsatiladi." },
];

export default function Landing() {
  useDocumentTitle(LANDING_TITLE);
  useMetaDescription(LANDING_DESCRIPTION);

  return (
    <>
      <section className="hero card card--accent" aria-labelledby="hero-title">
        <Floral name="rose" className="hero__floral hero__floral--rose floral--sway" />
        <Floral name="daisy" className="hero__floral hero__floral--daisy floral--sway" />
        <div className="hero__body">
          <h1 id="hero-title" className="hero__title">
            {APP_NAME}
          </h1>
          <p className="hero__lead">{LANDING_TITLE}</p>
          <p className="hero__text">Matematika olimpiadalari (1–11-sinf), ingliz va rus tili testlari. Natija darhol, sertifikat PDF ko&apos;rinishida.</p>
          <div className="hero__actions">
            <Link to="/login" className="btn btn--primary btn--lg">
              <span className="btn__label">Kirish</span>
            </Link>
            <Link to="/register" className="btn btn--secondary btn--lg">
              <span className="btn__label">Ro&apos;yxatdan o&apos;tish</span>
            </Link>
          </div>
          <p className="hero__verify">
            <Link to="/verify">
              <FiSearch aria-hidden="true" /> Sertifikatni tekshirish
            </Link>
          </p>
        </div>
      </section>

      <section className="pub-section" aria-labelledby="features-title">
        <h2 id="features-title" className="pub-section__title">
          Nimalar bor
        </h2>
        <ul className="feature-grid">
          {FEATURES.map(({ Icon, title, text }) => (
            <li key={title} className="feature card">
              <span className="feature__icon" aria-hidden="true">
                <Icon />
              </span>
              <h3 className="feature__title">{title}</h3>
              <p className="feature__text">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="pub-section" aria-labelledby="how-title">
        <h2 id="how-title" className="pub-section__title">
          Qanday ishlaydi
        </h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="step card">
              <span className="step__num" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h3 className="step__title">{s.title}</h3>
                <p className="step__text">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="pub-section" aria-labelledby="rules-title">
        <h2 id="rules-title" className="pub-section__title">
          Imtihon qoidalari
        </h2>
        <ul className="rules card">
          {RULES.map(({ Icon, text }) => (
            <li key={text} className="rule">
              <span className="rule__icon" aria-hidden="true">
                <Icon />
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <p className="pub-section__more">
          Batafsil: <Link to="/guide">Yo&apos;riqnoma</Link> · <Link to="/about">Biz haqimizda</Link>
        </p>
      </section>

      <ContactBlock />
    </>
  );
}

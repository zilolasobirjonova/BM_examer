import { Link } from 'react-router-dom';
import ContactBlock from '../../components/public/ContactBlock';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useMetaDescription from '../../hooks/useMetaDescription';
import { APP_NAME } from '../../utils/brand';

export const ABOUT_DESCRIPTION = `${APP_NAME} haqida: platformaning maqsadi, kimlar uchun mo'ljallangani va qanday ishlashi.`;

/** "Biz haqimizda": umumiy matn. Hech qanday statistika/raqam O'YLAB TOPILMAGAN. */
export default function About() {
  useDocumentTitle('Biz haqimizda');
  useMetaDescription(ABOUT_DESCRIPTION);

  return (
    <article className="pub-article">
      <header className="pub-article__head card card--accent">
        <h1 className="pub-article__title">Biz haqimizda</h1>
        <p className="pub-article__lead">
          {APP_NAME} — o&apos;quvchilar uchun olimpiada va testlarni onlayn yechish, o&apos;qituvchilar uchun esa ularni tayyorlash va natijalarni tahlil qilish
          platformasi.
        </p>
      </header>

      <section className="pub-section" aria-labelledby="about-goal">
        <h2 id="about-goal" className="pub-section__title">
          Maqsadimiz
        </h2>
        <div className="card pub-prose">
          <p>
            Maqsad — bilimni tekshirishni qulay, tushunarli va adolatli qilish: har bir o&apos;quvchi testni o&apos;z qurilmasidan, bir xil sharoitda yechsin, natijani
            kutmasdan darhol ko&apos;rsin, o&apos;qituvchi esa qo&apos;lda tekshirishga vaqt sarflamasdan natijalarning umumiy manzarasini ko&apos;ra olsin.
          </p>
        </div>
      </section>

      <section className="pub-section" aria-labelledby="about-who">
        <h2 id="about-who" className="pub-section__title">
          Kimlar uchun
        </h2>
        <ul className="pub-cards">
          <li className="card">
            <h3>O&apos;quvchilar</h3>
            <p>Matematika olimpiadalari (1–11-sinf), ingliz va rus tili testlarini yechish, natija va sertifikatni olish.</p>
          </li>
          <li className="card">
            <h3>O&apos;qituvchilar</h3>
            <p>Test va savollar banki yaratish, sinflar tuzish, testni sinflarga tayinlash, natijalar va savollar tahlilini ko&apos;rish.</p>
          </li>
          <li className="card">
            <h3>Maktab ma&apos;muriyati</h3>
            <p>Foydalanuvchilar, fanlar, sinflar va testlarni boshqarish; o&apos;qituvchi bo&apos;lish so&apos;rovlarini ko&apos;rib chiqish.</p>
          </li>
        </ul>
      </section>

      <section className="pub-section" aria-labelledby="about-how">
        <h2 id="about-how" className="pub-section__title">
          Qanday ishlaydi
        </h2>
        <div className="card pub-prose">
          <ol>
            <li>O&apos;qituvchi test tayyorlaydi va faollashtiradi; test kodi (BM-XXXXXX) hosil bo&apos;ladi.</li>
            <li>O&apos;quvchi ro&apos;yxatdan o&apos;tadi, testni ro&apos;yxatdan tanlaydi yoki kod kiritadi va belgilangan vaqt ichida yechadi.</li>
            <li>Javoblar yechish davomida saqlanib boriladi; vaqt tugasa yoki o&apos;quvchi yakunlasa, natija avtomatik hisoblanadi.</li>
            <li>
              Natijalar ochilgach o&apos;quvchi tahlil va sertifikatni oladi; sertifikatni <Link to="/verify">kod orqali tekshirish</Link> mumkin.
            </li>
          </ol>
          <p>
            Batafsil qadamlar va imtihon qoidalari — <Link to="/guide">Yo&apos;riqnoma</Link> sahifasida.
          </p>
        </div>
      </section>

      <ContactBlock />
    </article>
  );
}

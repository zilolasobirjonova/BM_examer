import { Link } from 'react-router-dom';
import ContactBlock from '../../components/public/ContactBlock';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useMetaDescription from '../../hooks/useMetaDescription';
import { APP_NAME } from '../../utils/brand';

export const GUIDE_DESCRIPTION = `${APP_NAME} yo'riqnomasi: o'quvchi, o'qituvchi va administrator uchun qisqa qadamlar, imtihon qoidalari va texnik talablar.`;

const SECTIONS = [
  { id: 'guide-student', label: "O'quvchi" },
  { id: 'guide-teacher', label: "O'qituvchi" },
  { id: 'guide-admin', label: 'Administrator' },
  { id: 'guide-rules', label: 'Imtihon qoidalari' },
  { id: 'guide-tech', label: 'Texnik talablar' },
];

export default function Guide() {
  useDocumentTitle("Yo'riqnoma");
  useMetaDescription(GUIDE_DESCRIPTION);

  return (
    <article className="pub-article">
      <header className="pub-article__head card card--accent">
        <h1 className="pub-article__title">Yo&apos;riqnoma</h1>
        <p className="pub-article__lead">Platformadan foydalanish bo&apos;yicha qisqa qadamlar.</p>
        <nav className="guide-toc" aria-label="Yo'riqnoma bo'limlari">
          <ul>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <section className="pub-section" id="guide-student" aria-labelledby="guide-student-title">
        <h2 id="guide-student-title" className="pub-section__title">
          O&apos;quvchi uchun
        </h2>
        <div className="card pub-prose">
          <ol>
            <li>
              <Link to="/register">Ro&apos;yxatdan o&apos;ting</Link> (yoki <Link to="/login">kiring</Link>). Sinf darajangizni profilda ko&apos;rsatishingiz mumkin.
            </li>
            <li>&quot;Testlar&quot; bo&apos;limidan testni tanlang yoki o&apos;qituvchi bergan test kodini (BM-XXXXXX) kiriting.</li>
            <li>Test sahifasida qoidalar va vaqtni ko&apos;ring, &quot;Testni boshlash&quot; tugmasini bosing.</li>
            <li>Javoblaringiz tanlangan zahoti saqlanib boradi. Savollar paneli orqali istalgan savolga o&apos;ting, keyin ko&apos;rmoqchi bo&apos;lganlarini belgilab qo&apos;ying.</li>
            <li>&quot;Yakunlash&quot; ni bosing yoki vaqt tugashini kuting: javoblar avtomatik topshiriladi.</li>
            <li>&quot;Natijalarim&quot; bo&apos;limida ball, foiz va (ochiq bo&apos;lsa) javoblar tahlilini ko&apos;ring. Natijalar ochilgach sertifikatni PDF sifatida yuklab oling.</li>
          </ol>
        </div>
      </section>

      <section className="pub-section" id="guide-teacher" aria-labelledby="guide-teacher-title">
        <h2 id="guide-teacher-title" className="pub-section__title">
          O&apos;qituvchi uchun
        </h2>
        <div className="card pub-prose">
          <ol>
            <li>
              O&apos;qituvchi bo&apos;lish uchun ro&apos;yxatdan o&apos;tishda o&apos;qituvchi so&apos;rovini yuboring (yoki profildan so&apos;rang). Administrator tasdiqlagach panelingiz o&apos;zgaradi.
            </li>
            <li>&quot;Testlarim&quot; bo&apos;limida yangi test yarating: fan, davomiylik, urinishlar soni, sinf darajasi, to&apos;liq ekran talabi va boshqa sozlamalar.</li>
            <li>Savollarni qo&apos;lda qo&apos;shing, Excel&apos;dan import qiling yoki savol bankidan oling. Formulalar uchun <code>$...$</code> belgisidan foydalaning.</li>
            <li>Testni faollashtiring: test kodi hosil bo&apos;ladi. Kirish sozlamasi orqali testni kod bilan hammaga yoki tanlangan sinflarga oching.</li>
            <li>&quot;Sinflar&quot; bo&apos;limida sinf tuzing, o&apos;quvchilarni qo&apos;shing va testlarni sinflarga tayinlang.</li>
            <li>Natijalar tabida reyting, urinish tafsiloti, oynadan chiqishlar va savollar tahlilini ko&apos;ring; natijalarni PDF yoki Excel&apos;ga yuklang.</li>
            <li>Test tugagach &quot;Yakunlash&quot; ni bosing: natijalarni ko&apos;rsatish sozlamasiga qarab o&apos;quvchilarga to&apos;g&apos;ri javoblar ochiladi.</li>
          </ol>
        </div>
      </section>

      <section className="pub-section" id="guide-admin" aria-labelledby="guide-admin-title">
        <h2 id="guide-admin-title" className="pub-section__title">
          Administrator uchun
        </h2>
        <div className="card pub-prose">
          <ol>
            <li>Bosh sahifada umumiy ko&apos;rsatkichlar va kutilayotgan o&apos;qituvchi so&apos;rovlarini ko&apos;ring.</li>
            <li>&quot;Foydalanuvchilar&quot; bo&apos;limida hisob yarating (alohida yoki Excel orqali ommaviy), rolini o&apos;zgartiring, parolni tiklang, nofaol qiling.</li>
            <li>O&apos;qituvchi so&apos;rovlarini tasdiqlang yoki rad eting.</li>
            <li>&quot;Fanlar&quot;, &quot;Testlar&quot; va &quot;Sinflar&quot; bo&apos;limlarida tizim ma&apos;lumotlarini boshqaring.</li>
          </ol>
        </div>
      </section>

      <section className="pub-section" id="guide-rules" aria-labelledby="guide-rules-title">
        <h2 id="guide-rules-title" className="pub-section__title">
          Imtihon qoidalari
        </h2>
        <div className="card pub-prose">
          <ul>
            <li>Vaqt server soati bo&apos;yicha hisoblanadi. Sahifani yangilash yoki vaqtincha aloqa uzilishi vaqtni to&apos;xtatmaydi; tugagach javoblar avtomatik topshiriladi.</li>
            <li>Test davomida boshqa oyna, tab yoki ilovaga o&apos;tish qayd etiladi va o&apos;qituvchiga ko&apos;rinadi. Oynadan ikkinchi marta chiqilsa, test avtomatik yakunlanadi.</li>
            <li>
              O&apos;qituvchi talab qilgan bo&apos;lsa, test to&apos;liq ekranda yechiladi; to&apos;liq ekrandan chiqish ham qayd etiladi. Qurilmangiz to&apos;liq ekranni qo&apos;llab-quvvatlamasa (masalan, iPhone),
              bu talab qo&apos;llanmaydi.
            </li>
            <li>Test bitta qurilmada yechiladi. Boshqa qurilmada davom ettirsangiz, avvalgisi bloklanadi.</li>
            <li>Urinishlar soni har bir testda ko&apos;rsatiladi; limit tugagan bo&apos;lsa, testni qayta boshlab bo&apos;lmaydi.</li>
            <li>Yakunlangan testning javoblarini o&apos;zgartirib bo&apos;lmaydi. To&apos;g&apos;ri javoblar o&apos;qituvchi sozlamasiga qarab ochiladi.</li>
          </ul>
        </div>
      </section>

      <section className="pub-section" id="guide-tech" aria-labelledby="guide-tech-title">
        <h2 id="guide-tech-title" className="pub-section__title">
          Texnik talablar
        </h2>
        <div className="card pub-prose">
          <ul>
            <li>Zamonaviy brauzer: Chrome yoki Edge 111+, Firefox 114+, Safari 16.4+ (JavaScript yoqilgan bo&apos;lishi kerak).</li>
            <li>Barqaror internet aloqasi. Aloqa uzilsa, javoblar qurilmada saqlanib, aloqa tiklangach yuboriladi, lekin vaqt to&apos;xtamaydi.</li>
            <li>Telefon, planshet va kompyuterda ishlaydi; katta ekranda savol va formulalarni o&apos;qish qulayroq.</li>
            <li>Imtihon vaqtida boshqa ilova va tablarni yoping: ularga o&apos;tish oynadan chiqish sifatida qayd etiladi.</li>
            <li>
              Sertifikatni <Link to="/verify">kod orqali tekshirish</Link> mumkin — tizimga kirish shart emas.
            </li>
          </ul>
        </div>
      </section>

      <ContactBlock />
    </article>
  );
}

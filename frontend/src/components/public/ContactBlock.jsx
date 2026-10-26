import { FiMail, FiPhone, FiSend } from 'react-icons/fi';
import { getContacts } from '../../utils/contact';

/**
 * Aloqa: Telegram / email / telefon — FAQAT build-time env (VITE_CONTACT_*) dan. Hech biri berilmasa (yoki yaroqsiz bo'lsa)
 * blok umuman chiqmaydi: soxta kontakt ko'rsatilmaydi. `contacts` — testlar uchun (standart: env).
 */
export default function ContactBlock({ contacts = getContacts(), id = 'contact' }) {
  if (!contacts.any) return null;
  const items = [
    contacts.telegram && { key: 'tg', Icon: FiSend, kind: 'Telegram', text: contacts.telegram.label, href: contacts.telegram.href, external: true },
    contacts.email && { key: 'em', Icon: FiMail, kind: 'Email', text: contacts.email.label, href: contacts.email.href },
    contacts.phone && { key: 'ph', Icon: FiPhone, kind: 'Telefon', text: contacts.phone.label, href: contacts.phone.href },
  ].filter(Boolean);
  return (
    <section className="pub-section" aria-labelledby={`${id}-title`} id={id}>
      <h2 id={`${id}-title`} className="pub-section__title">
        Aloqa
      </h2>
      <p className="pub-section__lead">Savol yoki taklifingiz bo&apos;lsa, biz bilan bog&apos;laning.</p>
      <ul className="pub-contact">
        {items.map(({ key, Icon, kind, text, href, external }) => (
          <li key={key}>
            <a className="pub-contact__item" href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
              <span className="pub-contact__icon" aria-hidden="true">
                <Icon />
              </span>
              <span className="pub-contact__text">
                <span className="pub-contact__kind">{kind}</span> <span className="pub-contact__value">{text}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

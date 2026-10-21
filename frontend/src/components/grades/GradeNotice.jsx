import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiInfo, FiX } from 'react-icons/fi';
import { Button } from '../common';
import useAuth from '../../hooks/useAuth';
import './Grades.css';

const KEY_PREFIX = 'bm:grade-notice-dismissed:';

function readDismissed(userId) {
  try {
    return window.localStorage.getItem(`${KEY_PREFIX}${userId}`) === '1';
  } catch {
    return false; // storage yopiq/xato: banner yopilgunicha ko'rinadi
  }
}
function writeDismissed(userId) {
  try {
    window.localStorage.setItem(`${KEY_PREFIX}${userId}`, '1');
  } catch {
    /* storage ishlamasa: faqat joriy ko'rishda yashiriladi */
  }
}

/**
 * Darajasi yo'q o'quvchiga yumshoq eslatma (darajali testlar ko'rinishi uchun). Yopilsa foydalanuvchi bo'yicha eslab qolinadi
 * (localStorage, xatoga chidamli). Daraja tanlangach (user.grade_level) o'zi yo'qoladi.
 */
export default function GradeNotice() {
  const { user } = useAuth();
  const [closed, setClosed] = useState(() => (user?.id != null ? readDismissed(user.id) : false));
  if (!user || user.role !== 'student' || user.grade_level != null || closed) return null;
  return (
    <section className="grade-banner" aria-label="Sinf darajasi">
      <FiInfo className="grade-banner__icon" aria-hidden="true" />
      <p className="grade-banner__text">
        <strong>Sinf darajangizni tanlang</strong> — darajali testlar ko&apos;rinishi uchun.
      </p>
      <div className="grade-banner__actions">
        <Link to="/profile" className="btn btn--secondary btn--sm">
          <span className="btn__label">Profilga o&apos;tish</span>
        </Link>
        <Button
          variant="ghost"
          size="sm"
          icon={<FiX aria-hidden="true" />}
          aria-label="Eslatmani yopish"
          onClick={() => {
            writeDismissed(user.id);
            setClosed(true);
          }}
        />
      </div>
    </section>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCheckCircle, FiCircle, FiList, FiPlus, FiX } from 'react-icons/fi';
import { Button } from '../../components/common';
import { isOnboardingDismissed, onboardingSteps, rememberDismiss } from '../../utils/onboarding';

/**
 * Boshlash ro'yxati (4 qadam). Hammasi bajarilsa — hech narsa chizilmaydi. `fresh` (testlar yo'q) bo'lsa to'liq karta
 * (yopib bo'lmaydi: dashboard bo'sh qoladi), aks holda "Yopish" tugmasi (localStorage, foydalanuvchi bo'yicha).
 */
export default function OnboardingChecklist({ userId, classes, tests, fresh = false }) {
  const [hidden, setHidden] = useState(() => isOnboardingDismissed(userId));
  const steps = onboardingSteps({ classes, tests });
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length || (hidden && !fresh)) return null;

  const dismiss = () => {
    rememberDismiss(userId);
    setHidden(true);
  };

  return (
    <section className="card card--accent onboard" aria-labelledby="onboard-title">
      <div className="onboard__head">
        <h2 id="onboard-title" className="onboard__title">
          {fresh ? 'Boshlaymiz: birinchi testingizni yarating' : 'Boshlash ro‘yxati'}
        </h2>
        {!fresh && (
          <Button variant="ghost" size="sm" icon={<FiX aria-hidden="true" />} onClick={dismiss} aria-label="Boshlash ro'yxatini yopish">
            Yopish
          </Button>
        )}
      </div>
      <p className="onboard__lead">
        {fresh ? "Hozircha testlaringiz yo'q. To'rt qadamda o'quvchilarga test o'tkazing." : 'Platformadan to‘liq foydalanish uchun qolgan qadamlar.'}
      </p>
      <div
        className="onboard__progress"
        role="progressbar"
        aria-label="Boshlash ro'yxati bajarilishi"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={doneCount}
        aria-valuetext={`${steps.length} qadamdan ${doneCount} tasi bajarildi`}
      >
        <span className="onboard__progress-fill" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <p className="onboard__count">
        {doneCount} / {steps.length} qadam bajarildi
      </p>
      <ol className="onboard__steps">
        {steps.map((s, i) => (
          <li key={s.id} className={`onboard__step ${s.done ? 'is-done' : ''}`}>
            <span className="onboard__num" aria-hidden="true">
              {s.done ? <FiCheckCircle /> : i + 1}
            </span>
            <div>
              <strong>{s.title}</strong>
              <span className="onboard__state">
                {s.done ? <FiCheckCircle aria-hidden="true" /> : <FiCircle aria-hidden="true" />} {s.done ? 'Bajarildi' : 'Kutilmoqda'}
              </span>
              <p>{s.text}</p>
              {!s.done && (
                <Link to={s.to} className="onboard__link" aria-label={`${s.title}: ${s.cta}`}>
                  {s.cta}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ol>
      {fresh && (
        <div className="onboard__actions">
          <Link to="/teacher/tests/new" className="btn btn--primary btn--lg">
            <FiPlus aria-hidden="true" />
            <span className="btn__label">Birinchi testni yaratish</span>
          </Link>
          <Link to="/teacher/banks" className="btn btn--secondary btn--lg">
            <FiList aria-hidden="true" />
            <span className="btn__label">Savol bankini ochish</span>
          </Link>
        </div>
      )}
    </section>
  );
}

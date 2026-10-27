import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCheckCircle, FiCircle, FiList, FiPlus, FiX } from 'react-icons/fi';
import { Button } from '../../components/common';
import { useT } from '../../i18n';
import { isOnboardingDismissed, onboardingSteps, rememberDismiss } from '../../utils/onboarding';

/**
 * Boshlash ro'yxati (4 qadam). Hammasi bajarilsa — hech narsa chizilmaydi. `fresh` (testlar yo'q) bo'lsa to'liq karta
 * (yopib bo'lmaydi: dashboard bo'sh qoladi), aks holda "Yopish" tugmasi (localStorage, foydalanuvchi bo'yicha).
 */
export default function OnboardingChecklist({ userId, classes, tests, fresh = false }) {
  const t = useT();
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
          {fresh ? t('teacher.onboarding.freshTitle') : t('teacher.onboarding.title')}
        </h2>
        {!fresh && (
          <Button variant="ghost" size="sm" icon={<FiX aria-hidden="true" />} onClick={dismiss} aria-label={t('teacher.onboarding.closeAria')}>
            {t('teacher.onboarding.close')}
          </Button>
        )}
      </div>
      <p className="onboard__lead">
        {fresh ? t('teacher.onboarding.freshLead') : t('teacher.onboarding.lead')}
      </p>
      <div
        className="onboard__progress"
        role="progressbar"
        aria-label={t('teacher.onboarding.progressAria')}
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={doneCount}
        aria-valuetext={t('teacher.onboarding.progressText', { total: steps.length, done: doneCount })}
      >
        <span className="onboard__progress-fill" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <p className="onboard__count">
        {t('teacher.onboarding.count', { done: doneCount, total: steps.length })}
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
                {s.done ? <FiCheckCircle aria-hidden="true" /> : <FiCircle aria-hidden="true" />} {s.done ? t('teacher.onboarding.done') : t('teacher.onboarding.pending')}
              </span>
              <p>{s.text}</p>
              {!s.done && (
                <Link to={s.to} className="onboard__link" aria-label={t('teacher.onboarding.ctaAria', { title: s.title, cta: s.cta })}>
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
            <span className="btn__label">{t('teacher.onboarding.firstTest')}</span>
          </Link>
          <Link to="/teacher/banks" className="btn btn--secondary btn--lg">
            <FiList aria-hidden="true" />
            <span className="btn__label">{t('teacher.onboarding.openBank')}</span>
          </Link>
        </div>
      )}
    </section>
  );
}

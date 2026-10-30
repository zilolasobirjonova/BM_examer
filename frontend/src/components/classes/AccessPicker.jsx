import { useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiPlus, FiUsers } from 'react-icons/fi';
import { listClasses } from '../../api/classes';
import { Button, EmptyState, RadioGroup, Skeleton } from '../common';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import { useI18n } from '../../i18n';
import { ACCESS_CLASSES, ACCESS_CODE } from '../../utils/classes';
import ClassFormModal from './ClassFormModal';
import ClassPicker from './ClassPicker';
import './Classes.css';

/**
 * "Kimlar yecha oladi": RadioGroup (kod / sinflar) + sinflar ro'yxati (faqat 'classes' tanlanganda yuklanadi) + "Yangi sinf".
 * Boshqariladigan komponent: `access` ('code'|'classes'), `classIds` (matn id'lar), `onAccessChange`, `onClassIdsChange`.
 * `knownClasses` — testga allaqachon tayinlangan sinflar [{id,name}] (ro'yxatda (masalan 200 dan keyin) bo'lmasa ham ko'rinsin).
 */
export default function AccessPicker({
  access,
  classIds,
  onAccessChange,
  onClassIdsChange,
  knownClasses = [],
  disabled = false,
  error,
  idPrefix = 'access',
}) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const canCreate = user?.role === 'admin'; // sinfni faqat admin yaratadi; o'qituvchi har qanday MAVJUD sinfni tanlaydi
  const options = [
    { value: ACCESS_CODE, label: t('classes.access.optCode'), description: t('classes.access.optCodeDesc') },
    { value: ACCESS_CLASSES, label: t('classes.access.optClasses'), description: t('classes.access.optClassesDesc') },
  ];
  const [requested, setRequested] = useState(access === ACCESS_CLASSES);
  const [created, setCreated] = useState([]);
  const [modal, setModal] = useState(false);
  const addRef = useRef(null);
  const need = requested || access === ACCESS_CLASSES;

  const state = useAsync(
    (signal) => (need ? listClasses({ page_size: 200, ordering: 'name' }, { signal }) : Promise.resolve(null)),
    `access-classes:${need}`,
  );

  const classes = useMemo(() => {
    const byId = new Map();
    (state.data?.results ?? []).forEach((c) => byId.set(String(c.id), c));
    created.forEach((c) => byId.set(String(c.id), c));
    knownClasses.forEach((c) => {
      if (!byId.has(String(c.id))) byId.set(String(c.id), { id: c.id, name: c.name });
    });
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, lang));
  }, [state.data, created, knownClasses, lang]);

  const changeAccess = (value) => {
    if (value === ACCESS_CLASSES) setRequested(true);
    onAccessChange(value);
  };

  const onCreated = (saved) => {
    setCreated((list) => [...list, saved]);
    onClassIdsChange([...new Set([...classIds.map(String), String(saved.id)])]);
    setModal(false);
    toast.success(t('classes.access.created', { name: saved.name }));
    setTimeout(() => addRef.current?.focus(), 0);
  };

  const showList = access === ACCESS_CLASSES;
  const loadingFirst = state.loading && !state.data && classes.length === 0;

  return (
    <div className="access-picker">
      <RadioGroup legend={t('classes.access.legend')} name={`${idPrefix}-radio`} options={options} value={access} onChange={changeAccess} disabled={disabled} required />
      {showList && (
        <div className="access-picker__classes">
          {loadingFirst ? (
            <div role="status">
              <span className="sr-only">{t('classes.access.loading')}</span>
              <Skeleton height={20} width="50%" />
              <Skeleton height={20} width="40%" style={{ marginTop: 10 }} />
            </div>
          ) : state.error && classes.length === 0 ? (
            <p className="field__error" role="alert">
              {t('classes.access.loadError', { message: state.error.message })}{' '}
              <button type="button" className="link-btn" onClick={state.reload}>
                {t('common.retry')}
              </button>
            </p>
          ) : classes.length === 0 ? (
            <EmptyState
              compact
              icon={<FiUsers />}
              title={t('classes.access.emptyTitle')}
              description={canCreate ? t('classes.access.emptyDesc') : t('classes.access.emptyDescReadonly')}
              action={
                canCreate ? (
                  <Button ref={addRef} icon={<FiPlus aria-hidden="true" />} onClick={() => setModal(true)} disabled={disabled}>
                    {t('classes.access.createFirst')}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <ClassPicker legend={t('classes.access.pickLegend')} classes={classes} value={classIds} onChange={onClassIdsChange} disabled={disabled} error={error} />
              {!disabled && canCreate && (
                <Button ref={addRef} variant="secondary" size="sm" icon={<FiPlus aria-hidden="true" />} onClick={() => setModal(true)}>
                  {t('classes.access.newClass')}
                </Button>
              )}
            </>
          )}
          {classes.length === 0 && error && !loadingFirst && (
            <p className="field__error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
      {modal && canCreate && <ClassFormModal onClose={() => setModal(false)} onSaved={onCreated} />}
    </div>
  );
}

import { useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiPlus, FiUsers } from 'react-icons/fi';
import { listClasses } from '../../api/classes';
import { Button, EmptyState, RadioGroup, Skeleton } from '../common';
import useAsync from '../../hooks/useAsync';
import { ACCESS_CLASSES, ACCESS_CODE } from '../../utils/classes';
import ClassFormModal from './ClassFormModal';
import ClassPicker from './ClassPicker';
import './Classes.css';

const OPTIONS = [
  { value: ACCESS_CODE, label: 'Hamma — test kodi bilan', description: "Test kodini bilgan har bir o'quvchi uni topib, yecha oladi." },
  {
    value: ACCESS_CLASSES,
    label: 'Faqat tanlangan sinflar',
    description: "Faqat tanlangan sinflarning o'quvchilari testni ko'radi va yecha oladi; boshqalarga u mavjud emasdek ko'rinadi.",
  },
];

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
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'uz'));
  }, [state.data, created, knownClasses]);

  const changeAccess = (value) => {
    if (value === ACCESS_CLASSES) setRequested(true);
    onAccessChange(value);
  };

  const onCreated = (saved) => {
    setCreated((list) => [...list, saved]);
    onClassIdsChange([...new Set([...classIds.map(String), String(saved.id)])]);
    setModal(false);
    toast.success(`"${saved.name}" sinfi yaratildi`);
    setTimeout(() => addRef.current?.focus(), 0);
  };

  const showList = access === ACCESS_CLASSES;
  const loadingFirst = state.loading && !state.data && classes.length === 0;

  return (
    <div className="access-picker">
      <RadioGroup legend="Test kimlarga ochiq" name={`${idPrefix}-radio`} options={OPTIONS} value={access} onChange={changeAccess} disabled={disabled} required />
      {showList && (
        <div className="access-picker__classes">
          {loadingFirst ? (
            <div role="status">
              <span className="sr-only">Sinflar yuklanmoqda…</span>
              <Skeleton height={20} width="50%" />
              <Skeleton height={20} width="40%" style={{ marginTop: 10 }} />
            </div>
          ) : state.error && classes.length === 0 ? (
            <p className="field__error" role="alert">
              Sinflar ro&apos;yxatini yuklab bo&apos;lmadi: {state.error.message}{' '}
              <button type="button" className="link-btn" onClick={state.reload}>
                Qayta urinish
              </button>
            </p>
          ) : classes.length === 0 ? (
            <EmptyState
              compact
              icon={<FiUsers />}
              title="Sizda hali sinflar yo'q"
              description="Testni sinflarga tayinlash uchun avval sinf yarating, so'ng unga o'quvchilarni qo'shing."
              action={
                <Button ref={addRef} icon={<FiPlus aria-hidden="true" />} onClick={() => setModal(true)} disabled={disabled}>
                  Birinchi sinfni yaratish
                </Button>
              }
            />
          ) : (
            <>
              <ClassPicker legend="Sinflarni tanlang" classes={classes} value={classIds} onChange={onClassIdsChange} disabled={disabled} error={error} />
              {!disabled && (
                <Button ref={addRef} variant="secondary" size="sm" icon={<FiPlus aria-hidden="true" />} onClick={() => setModal(true)}>
                  Yangi sinf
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
      {modal && <ClassFormModal onClose={() => setModal(false)} onSaved={onCreated} />}
    </div>
  );
}

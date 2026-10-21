import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiArrowDown, FiArrowUp, FiCheck, FiRefreshCw, FiX } from 'react-icons/fi';
import { Badge, Button, ConfirmModal, ErrorState, Skeleton } from '../../components/common';
import { QUESTION_TYPE_LABELS, label } from '../../utils/labels';
import { errorWithHint, parseApiError } from '../../utils/extractApiError';
import { plainMathLabel } from '../../utils/plainMath';
import './QuestionReorder.css';

const MOVE = { up: -1, down: 1 };

function move(list, index, delta) {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = list.slice();
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/**
 * Savollar tartibini o'zgartirish oynasi (test — faqat draft; bank).
 * Qaror: O'ZGARISH OPTIMISTIK EMAS — ro'yxat mahalliy qayta tartiblanadi va "Tartibni saqlash" bilan BIR so'rovda
 * yuboriladi (backend butun permutatsiyani atomik yozadi; har harakatda API chaqirish sekin va poyga xavfi). Saqlanmagan
 * o'zgarish bo'lsa: Bekor qilishda tasdiq, sahifadan chiqishda brauzer ogohlantirishi.
 * Asosiy usul — "Yuqoriga/Pastga" tugmalari (klaviatura va ekran o'quvchi uchun; harakat `aria-live` bilan e'lon qilinadi).
 * Drag-and-drop ataylab YO'Q: HTML5 DnD sensorli ekran va klaviaturada ishonchsiz, tugmalar hamma holatni qoplaydi.
 * Saqlashda 409 test_not_draft / 400 invalid_order bo'lsa: tushunarli xabar va ro'yxat serverdan QAYTA yuklanadi.
 *
 * @param {object} props
 * @param {(signal:AbortSignal) => Promise<Array>} props.load  butun savollar ro'yxati (tartib bo'yicha)
 * @param {(ids:number[]) => Promise} props.save
 * @param {(saved:boolean) => void} props.onClose
 */
export default function QuestionReorder({ load, save, onClose, title = 'Savollar tartibi' }) {
  const [initial, setInitial] = useState(null); // [id]
  const [items, setItems] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [nonce, setNonce] = useState(0);
  const btnRefs = useRef({});
  const loadRef = useRef(load);
  const focusAfter = useRef(null);

  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    const controller = new AbortController();
    loadRef
      .current(controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return;
        setItems(list);
        setInitial(list.map((q) => q.id));
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
        setLoadError(parseApiError(err));
      });
    return () => controller.abort();
  }, [nonce]);

  const dirty = Boolean(items && initial) && items.some((q, i) => q.id !== initial[i]);

  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // Harakatdan keyin fokus shu savolning tugmasida qoladi (chegarada o'chgan tugma o'rniga ikkinchisiga).
  useEffect(() => {
    const f = focusAfter.current;
    if (!f) return;
    focusAfter.current = null;
    const el = btnRefs.current[`${f.id}:${f.dir}`];
    const alt = btnRefs.current[`${f.id}:${f.dir === 'up' ? 'down' : 'up'}`];
    (el && !el.disabled ? el : alt)?.focus();
  }, [items]);

  const moveItem = useCallback((index, dir) => {
    setSaveError('');
    setItems((prev) => {
      const next = move(prev, index, MOVE[dir]);
      if (next === prev) return prev;
      focusAfter.current = { id: prev[index].id, dir };
      setAnnounce(`${index + 1}-o'rindagi savol ${index + MOVE[dir] + 1}-o'ringa ko'chirildi. Jami ${next.length} ta savol.`);
      return next;
    });
  }, []);

  const doSave = async () => {
    if (saving || !dirty) return;
    setSaving(true);
    setSaveError('');
    try {
      await save(items.map((q) => q.id));
      toast.success('Savollar tartibi saqlandi');
      onClose(true);
    } catch (err) {
      const parsed = parseApiError(err);
      const message = errorWithHint(err);
      if (parsed.code === 'invalid_order' || parsed.code === 'test_not_draft' || parsed.status === 404) {
        // Server holati o'zgargan: ro'yxatni qayta yuklaymiz (mahalliy tartib bekor bo'ladi).
        setItems(null);
        setInitial(null);
        setNonce((n) => n + 1);
        setSaveError(`${message} Ro'yxat serverdan qayta yuklandi.`);
      } else {
        setSaveError(message);
      }
      setSaving(false);
    }
  };

  const requestCancel = () => {
    if (saving) return;
    if (dirty) setConfirmCancel(true);
    else onClose(false);
  };

  if (loadError) {
    return <ErrorState title="Savollarni yuklab bo'lmadi" message={loadError.message} onRetry={() => {
          setLoadError(null);
          setNonce((n) => n + 1);
        }}
      />;
  }

  return (
    <section className="reorder card" aria-labelledby="reorder-title" aria-busy={!items}>
      <div className="reorder__head">
        <h2 id="reorder-title" className="reorder__title">
          {title}
        </h2>
        <div className="reorder__actions">
          <Button icon={<FiCheck aria-hidden="true" />} onClick={doSave} loading={saving} disabled={!dirty || saving}>
            Tartibni saqlash
          </Button>
          <Button variant="secondary" icon={<FiX aria-hidden="true" />} onClick={requestCancel} disabled={saving}>
            Bekor qilish
          </Button>
        </div>
      </div>
      <p className="reorder__hint">
        Har bir savolning &quot;Yuqoriga&quot; / &quot;Pastga&quot; tugmalari bilan o&apos;rnini almashtiring, so&apos;ng &quot;Tartibni saqlash&quot; ni bosing.
        {dirty ? ' Saqlanmagan o‘zgarish bor.' : ''}
      </p>
      {saveError && (
        <div className="reorder__error" role="alert">
          <FiRefreshCw aria-hidden="true" />
          <span>{saveError}</span>
        </div>
      )}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announce}
      </div>
      {!items ? (
        <div role="status">
          <span className="sr-only">Savollar yuklanmoqda…</span>
          <Skeleton height={44} />
          <Skeleton height={44} style={{ marginTop: 8 }} />
          <Skeleton height={44} style={{ marginTop: 8 }} />
        </div>
      ) : (
        <ol className="reorder__list" aria-label="Savollar tartibi ro'yxati">
          {items.map((q, i) => {
            const text = plainMathLabel(q.text) || q.text;
            return (
              <li key={q.id} className="reorder__item" data-testid="reorder-item">
                <span className="reorder__num">{i + 1}.</span>
                <span className="reorder__text" title={text}>
                  {text}
                </span>
                <Badge variant="primary">{label(QUESTION_TYPE_LABELS, q.question_type)}</Badge>
                <span className="reorder__moves">
                  <Button
                    ref={(el) => {
                      btnRefs.current[`${q.id}:up`] = el;
                    }}
                    variant="secondary"
                    size="sm"
                    icon={<FiArrowUp aria-hidden="true" />}
                    onClick={() => moveItem(i, 'up')}
                    disabled={i === 0 || saving}
                    aria-label={`${i + 1}-savolni yuqoriga ko'chirish`}
                  />
                  <Button
                    ref={(el) => {
                      btnRefs.current[`${q.id}:down`] = el;
                    }}
                    variant="secondary"
                    size="sm"
                    icon={<FiArrowDown aria-hidden="true" />}
                    onClick={() => moveItem(i, 'down')}
                    disabled={i === items.length - 1 || saving}
                    aria-label={`${i + 1}-savolni pastga ko'chirish`}
                  />
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <ConfirmModal
        open={confirmCancel}
        danger
        title="O'zgarishlar bekor qilinsinmi?"
        confirmLabel="Ha, bekor qilish"
        cancelLabel="Tahrirni davom ettirish"
        onConfirm={async () => {
          setConfirmCancel(false);
          onClose(false);
        }}
        onCancel={() => setConfirmCancel(false)}
      >
        <p>Saqlanmagan tartib o&apos;zgarishlari yo&apos;qoladi.</p>
      </ConfirmModal>
    </section>
  );
}

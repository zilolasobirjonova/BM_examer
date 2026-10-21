import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiBarChart2, FiCalendar, FiClipboard, FiEdit2, FiKey, FiPlus, FiTrash2, FiUpload, FiUser, FiUserMinus, FiUserPlus, FiUsers } from 'react-icons/fi';
import { deleteClass, getClass, listStudents, removeStudent, removeStudents } from '../../api/classes';
import { listTests } from '../../api/tests';
import { Badge, Button, ConfirmModal, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Skeleton } from '../common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useUrlFilters from '../../hooks/useUrlFilters';
import { errorWithHint, extractApiError } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import { STATUS_LABELS, STATUS_VARIANTS, label } from '../../utils/labels';
import { testsOfClass } from '../../utils/classes';
import BulkStudentsModal from '../users/BulkStudentsModal';
import { formatGrade } from '../../utils/grades';
import ResetPasswordFlow from '../users/ResetPasswordFlow';
import AddStudentsModal from './AddStudentsModal';
import ClassFormModal from './ClassFormModal';
import '../../pages/admin/Admin.css';
import './Classes.css';

const DEFAULT_FILTERS = { search: '', ordering: 'username', page: 1, pageSize: 20 };
const TESTS_LIMIT = 100;

function ClassTests({ classId, mode }) {
  const isAdmin = mode === 'admin';
  const tests = useAsync((signal) => listTests({ access: 'classes', page_size: TESTS_LIMIT, ordering: '-created_at' }, { signal }), `class-tests:${classId}`);
  const rows = testsOfClass(tests.data?.results, classId);
  const truncated = (tests.data?.count ?? 0) > TESTS_LIMIT;
  const testHref = (t) => (isAdmin ? `/admin/tests/${t.id}` : `/teacher/tests/${t.id}`);

  return (
    <section className="class-section" aria-labelledby="class-tests-title" aria-busy={tests.loading}>
      <div className="class-section__head">
        <h2 id="class-tests-title">Tayinlangan testlar</h2>
        {!isAdmin && (
          <Link to="/teacher/tests/new" className="btn btn--secondary btn--sm">
            <FiPlus aria-hidden="true" />
            <span className="btn__label">Yangi test</span>
          </Link>
        )}
      </div>
      {tests.error ? (
        <ErrorState message={tests.error.message} onRetry={tests.reload} compact />
      ) : tests.loading && !tests.data ? (
        <div role="status">
          <span className="sr-only">Testlar yuklanmoqda…</span>
          <Skeleton height={56} radius="12px" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          compact
          icon={<FiClipboard />}
          title="Bu sinfga hali test tayinlanmagan"
          description={isAdmin ? undefined : "Test yaratishda yoki test sozlamalarida \"Kim yecha oladi\" bo'limidan shu sinfni tanlang."}
        />
      ) : (
        <ul className="class-tests">
          {rows.map((t) => (
            <li key={t.id} className="class-tests__item">
              <div className="class-tests__main">
                <Link to={testHref(t)} className="cell-title cell-wrap">
                  {t.title}
                </Link>
                <span className="class-tests__badges">
                  <Badge variant={STATUS_VARIANTS[t.status]}>{label(STATUS_LABELS, t.status)}</Badge>
                  <span className="cell-mono cell-sub">{t.test_code}</span>
                </span>
              </div>
              {!isAdmin && (
                <Link to={`/teacher/tests/${t.id}?tab=results&class=${classId}`} className="btn btn--secondary btn--sm" aria-label={`Natijalar (shu sinf bo'yicha): ${t.title}`}>
                  <FiBarChart2 aria-hidden="true" />
                  <span className="btn__label">Natijalar</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {truncated && (
        <p className="class-tests__note" role="note">
          Cheklov: ro&apos;yxat sinflarga tayinlangan dastlabki {TESTS_LIMIT} ta (eng yangi) test ichidan tuziladi, shuning uchun eski testlar ko&apos;rinmasligi mumkin.
        </p>
      )}
    </section>
  );
}

/**
 * Sinf tafsiloti (teacher: /teacher/classes/:id, admin: /admin/classes/:id — backend admin uchun ham tahrirlash va a'zolarni
 * boshqarishga ruxsat beradi). Sarlavha, a'zolar jadvali (qidiruv, tartib, sahifalash, bitta/ommaviy olib tashlash,
 * "O'quvchi qo'shish"), tayinlangan testlar.
 * @param {{ mode: 'teacher' | 'admin' }} props
 */
export default function ClassDetail({ mode }) {
  const isAdmin = mode === 'admin';
  const base = isAdmin ? '/admin/classes' : '/teacher/classes';
  const { id } = useParams();
  const navigate = useNavigate();
  const validId = /^\d{1,18}$/.test(id || '');
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);

  const cls = useAsync((signal) => (validId ? getClass(id, { signal }) : Promise.reject({ isAxiosError: true, response: { status: 404, data: {} } })), `class:${id}`);
  const school = cls.data && String(cls.data.id) === String(id) ? cls.data : null;
  useDocumentTitle(school ? `${school.name} — sinf` : 'Sinf');

  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, ordering: filters.ordering };
  const students = useAsync(
    (signal) => (validId ? listStudents(id, params, { signal }) : Promise.resolve(null)),
    JSON.stringify([id, params]),
  );

  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false); // fayldan ommaviy yaratish (Bosqich 9b)
  const [resetting, setResetting] = useState(null); // parolni tiklash oqimi (a'zo qatori)
  const [dialog, setDialog] = useState(null); // 'delete'
  const [removing, setRemoving] = useState(null); // bitta o'quvchi
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selected, setSelected] = useState(() => new Set());

  const rows = students.data?.results ?? [];
  const count = students.data?.count ?? 0;
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someOnPage = rows.some((r) => selected.has(r.id));

  const toggleRow = (rowId) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  const togglePage = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPage) rows.forEach((r) => next.delete(r.id));
      else rows.forEach((r) => next.add(r.id));
      return next;
    });

  const reloadAll = () => {
    cls.reload();
    students.reload();
  };

  const afterRemoval = (removedCount, removedIds) => {
    setSelected((prev) => {
      const next = new Set(prev);
      removedIds.forEach((x) => next.delete(x));
      return next;
    });
    const removedAllOnPage = rows.every((r) => removedIds.includes(r.id));
    if (removedAllOnPage && filters.page > 1) update({ page: filters.page - 1 });
    cls.reload();
    students.reload();
    return removedCount;
  };

  const confirmRemoveOne = async () => {
    const target = removing;
    await removeStudent(id, target.id);
    setRemoving(null);
    toast.success(`${target.full_name} sinfdan olib tashlandi`);
    afterRemoval(1, [target.id]);
  };

  const confirmRemoveBulk = async () => {
    const ids = [...selected];
    const result = await removeStudents(id, ids);
    setBulkOpen(false);
    toast.success(`${result?.removed ?? ids.length} ta o'quvchi sinfdan olib tashlandi`);
    afterRemoval(ids.length, ids);
  };

  const confirmDelete = async () => {
    try {
      await deleteClass(id);
    } catch (err) {
      if (err?.response?.status === 409) toast.error("Sinf o'chirilmadi: u testga tayinlangan");
      throw err;
    }
    setDialog(null);
    toast.success(`"${school.name}" sinfi o'chirildi`);
    navigate(base);
  };

  const backLink = { to: base, label: 'Sinflar' };

  if (cls.error && !school) {
    const gone = cls.error.status === 404;
    return (
      <div className="admin-page">
        <PageHeader title="Sinf" back={backLink} />
        <ErrorState
          title={gone ? 'Sinf topilmadi' : "Sinfni yuklab bo'lmadi"}
          message={gone ? (isAdmin ? 'Bunday sinf mavjud emas.' : 'Bunday sinf mavjud emas yoki u sizga tegishli emas.') : cls.error.message}
          onRetry={gone ? undefined : cls.reload}
        />
      </div>
    );
  }

  if (!school) {
    return (
      <div className="admin-page" aria-busy="true">
        <PageHeader title="Sinf yuklanmoqda…" back={backLink} />
        <div className="card" role="status">
          <span className="sr-only">Sinf yuklanmoqda…</span>
          <Skeleton height={18} width="40%" />
          <Skeleton height={14} style={{ marginTop: 14 }} />
        </div>
      </div>
    );
  }

  const columns = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          className="checkbox__input"
          aria-label="Sahifadagi barcha o'quvchilarni tanlash"
          checked={allOnPage}
          ref={(el) => {
            if (el) el.indeterminate = !allOnPage && someOnPage;
          }}
          onChange={togglePage}
          disabled={rows.length === 0}
        />
      ),
      width: 44,
      render: (s) => (
        <input
          type="checkbox"
          className="checkbox__input"
          aria-label={`Tanlash: ${s.full_name} (@${s.username})`}
          checked={selected.has(s.id)}
          onChange={() => toggleRow(s.id)}
        />
      ),
    },
    {
      key: 'username',
      header: "O'quvchi",
      sortable: true,
      className: 'wrap',
      render: (s) => (
        <>
          <span className="cell-title cell-wrap">{s.full_name}</span>
          <span className="cell-sub cell-wrap">@{s.username}</span>
        </>
      ),
    },
    { key: 'grade_level', header: 'Sinf darajasi', render: (s) => formatGrade(s.grade_level) || <span className="cell-muted">Tanlanmagan</span> },
    { key: 'joined_at', header: "Qo'shilgan", sortable: true, render: (s) => formatDate(s.joined_at) },
    { key: 'last_login', header: 'Oxirgi kirish', render: (s) => (s.last_login ? formatDate(s.last_login, { withTime: true }) : <span className="cell-muted">Hali kirmagan</span>) },
    {
      key: 'actions',
      header: 'Amallar',
      hideHeader: true,
      render: (s) => (
        <div className="row-actions">
          <Button variant="secondary" size="sm" icon={<FiKey aria-hidden="true" />} onClick={() => setResetting(s)} aria-label={`Parolni tiklash: ${s.full_name} (@${s.username})`}>
            Parolni tiklash
          </Button>
          <Button variant="danger" size="sm" icon={<FiUserMinus aria-hidden="true" />} onClick={() => setRemoving(s)} aria-label={`Sinfdan olib tashlash: ${s.full_name}`}>
            Olib tashlash
          </Button>
        </div>
      ),
    },
  ];

  const hasSearch = Boolean(filters.search);

  return (
    <div className="admin-page">
      <PageHeader
        title={school.name}
        back={backLink}
        description={school.description || undefined}
        actions={
          <div className="status-actions">
            <Button variant="secondary" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setEditing(true)}>
              Tahrirlash
            </Button>
            <Button variant="danger" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDialog('delete')}>
              O&apos;chirish
            </Button>
          </div>
        }
      />

      <ul className="class-head" aria-label="Sinf haqida qisqacha">
        <li>
          <FiUsers aria-hidden="true" /> {school.students_count} ta o&apos;quvchi
        </li>
        <li>
          <FiClipboard aria-hidden="true" /> {school.tests_count} ta test
        </li>
        <li>
          <FiCalendar aria-hidden="true" /> Yaratilgan: {formatDate(school.created_at)}
        </li>
        {isAdmin && (
          <li>
            <FiUser aria-hidden="true" /> O&apos;qituvchi: {school.owner_name}
          </li>
        )}
      </ul>

      <section className="class-section" aria-labelledby="class-students-title" aria-busy={students.loading}>
        <div className="class-section__head">
          <h2 id="class-students-title">O&apos;quvchilar</h2>
          <div className="class-section__actions">
            <Button variant="secondary" icon={<FiUpload aria-hidden="true" />} onClick={() => setImporting(true)}>
              Fayldan qo&apos;shish
            </Button>
            <Button icon={<FiUserPlus aria-hidden="true" />} onClick={() => setAdding(true)}>
              O&apos;quvchi qo&apos;shish
            </Button>
          </div>
        </div>

        <div className="toolbar">
          <SearchInput label="O'quvchini qidirish" placeholder="Login yoki ism…" value={filters.search} onChange={(search) => update({ search })} />
        </div>

        {selected.size > 0 && (
          <div className="class-bulk-bar" role="region" aria-label="Tanlangan o'quvchilar">
            <p aria-live="polite">{selected.size} ta o&apos;quvchi tanlandi</p>
            <Button variant="danger" size="sm" icon={<FiUserMinus aria-hidden="true" />} onClick={() => setBulkOpen(true)}>
              Tanlanganlarni olib tashlash
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Tanlovni bekor qilish
            </Button>
          </div>
        )}

        {students.error ? (
          <ErrorState
            message={students.error.message}
            onRetry={() => {
              if (students.error?.status === 404 && filters.page > 1) update({ page: 1 });
              else students.reload();
            }}
          />
        ) : (
          <>
            <DataTable
              caption="Sinf o'quvchilari"
              columns={columns}
              rows={rows}
              loading={students.loading}
              ordering={filters.ordering}
              onOrderingChange={(ordering) => update({ ordering })}
              rowClassName={(s) => (selected.has(s.id) ? 'is-selected' : '')}
              emptyContent={
                <EmptyState
                  icon={<FiUsers />}
                  title={hasSearch ? 'Hech narsa topilmadi' : "Bu sinfda hali o'quvchilar yo'q"}
                  description={
                    hasSearch
                      ? "Boshqa so'z bilan qidirib ko'ring."
                      : "\"O'quvchi qo'shish\" orqali ro'yxatdan o'tgan o'quvchilarni login bo'yicha qo'shing yoki \"Fayldan qo'shish\" orqali Excel/CSV fayldan yangi akkauntlar yarating."
                  }
                  action={
                    !hasSearch ? (
                      <Button icon={<FiUserPlus aria-hidden="true" />} onClick={() => setAdding(true)}>
                        O&apos;quvchi qo&apos;shish
                      </Button>
                    ) : null
                  }
                />
              }
            />
            <Pagination
              page={filters.page}
              pageSize={filters.pageSize}
              count={count}
              disabled={students.loading}
              onPageChange={(page) => update({ page })}
              onPageSizeChange={(pageSize) => update({ pageSize })}
              label="O'quvchilar sahifalash"
            />
          </>
        )}
      </section>

      <ClassTests classId={id} mode={mode} />

      {editing && (
        <ClassFormModal
          schoolClass={school}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setEditing(false);
            toast.success(`"${saved.name}" saqlandi`);
            cls.reload();
          }}
        />
      )}
      {adding && (
        <AddStudentsModal
          classId={id}
          className={school.name}
          onClose={() => setAdding(false)}
          onChanged={reloadAll}
          onOpenBulk={() => {
            setAdding(false);
            setImporting(true);
          }}
        />
      )}
      {importing && <BulkStudentsModal classId={id} className={school.name} onClose={() => setImporting(false)} onDone={reloadAll} />}
      {resetting && <ResetPasswordFlow target={resetting} onClose={() => setResetting(null)} />}

      <ConfirmModal
        open={Boolean(removing)}
        danger
        title="O'quvchini sinfdan olib tashlash"
        confirmLabel="Ha, olib tashlash"
        onConfirm={confirmRemoveOne}
        onCancel={() => setRemoving(null)}
        getErrorMessage={extractApiError}
      >
        {removing && (
          <>
            <p>
              <strong>{removing.full_name}</strong> (@{removing.username}) <strong>{school.name}</strong> sinfidan olib tashlanadi. Uning akkaunti va natijalari saqlanadi.
            </p>
            <p>Shu sinfga tayinlangan testlarni u endi ko&apos;rmaydi va yangi urinish boshlay olmaydi; boshlangan (ochiq) urinishi davom etadi.</p>
          </>
        )}
      </ConfirmModal>

      <ConfirmModal
        open={bulkOpen}
        danger
        title="Tanlangan o'quvchilarni olib tashlash"
        confirmLabel="Ha, olib tashlash"
        onConfirm={confirmRemoveBulk}
        onCancel={() => setBulkOpen(false)}
        getErrorMessage={extractApiError}
      >
        <p>
          <strong>{selected.size}</strong> ta o&apos;quvchi <strong>{school.name}</strong> sinfidan olib tashlanadi. Akkaunt va natijalar saqlanadi.
        </p>
        <p>Ular shu sinfga tayinlangan testlarda yangi urinish boshlay olmaydi; ochiq urinishlari davom etadi.</p>
      </ConfirmModal>

      <ConfirmModal
        open={dialog === 'delete'}
        danger
        title="Sinfni o'chirish"
        confirmLabel="Ha, o'chirish"
        onConfirm={confirmDelete}
        onCancel={() => setDialog(null)}
        getErrorMessage={errorWithHint}
      >
        <p>
          <strong>{school.name}</strong> sinfi o&apos;chiriladi: {school.students_count} ta o&apos;quvchining a&apos;zoligi va testlarga tayinlashlar uziladi. Akkauntlar o&apos;chmaydi.
        </p>
        <p>Agar sinf tugallanmagan testning yagona sinfi bo&apos;lsa, o&apos;chirib bo&apos;lmaydi.</p>
      </ConfirmModal>
    </div>
  );
}

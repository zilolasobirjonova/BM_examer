import client from './client';
import { get } from './http';

// Sinflar (Bosqich 8). Teacher — faqat O'Z sinflari, admin — hammasi (`?owner=`), student — faqat a'zo sinflari
// (cheklangan maydonlar: id, name, owner_name, students_count; yozish 403).
// Staff qatori: id, name, description, owner, owner_name, students_count, tests_count, created_at.
// params: search, ordering (name|created_at|students_count, '-' bilan kamayish), owner, page, page_size (<=200).
export const listClasses = (params, opts) => get('/classes/', params, opts);
export const getClass = (id, opts) => get(`/classes/${id}/`, undefined, opts);

// 400 name `already_taken` — sinf nomi (egasi doirasida, katta-kichik harfsiz) takrorlanmaydi.
export const createClass = (data) => client.post('/classes/', data).then((r) => r.data);
export const updateClass = (id, data) => client.patch(`/classes/${id}/`, data).then((r) => r.data);
// 204. 409 class_in_use — tugallanmagan `classes` testning YAGONA sinfi bo'lsa.
export const deleteClass = (id) => client.delete(`/classes/${id}/`).then((r) => r.data);

// A'zolar (paginated). params: search (login/ism), ordering (joined_at|username, '-' bilan kamayish), page, page_size.
// Qator: id (o'quvchi id), username, full_name, joined_at, last_login.
export const listStudents = (classId, params, opts) => get(`/classes/${classId}/students/`, params, opts);
// {usernames?: [...], student_ids?: [...]} (jami <= 500) -> {added, already_members, not_found, not_found_ids, not_students} (qisman natija).
export const addStudents = (classId, data) => client.post(`/classes/${classId}/students/`, data).then((r) => r.data);
export const removeStudent = (classId, studentId) => client.delete(`/classes/${classId}/students/${studentId}/`).then((r) => r.data);
// {student_ids} -> {removed}
export const removeStudents = (classId, studentIds) =>
  client.post(`/classes/${classId}/students/remove/`, { student_ids: studentIds }).then((r) => r.data);

// Sinf jamlama jadvali (faqat o'qituvchi/admin). params: tests (id'lar massivi; bo'sh bo'lsa backend yakunlangan hamma testni oladi),
// title (ixtiyoriy). Xatolar: 400 invalid_tests | no_tests | multiple_tests_per_subject ({subject, test_ids}), 404 begona sinf,
// 400 test_not_in_class ({test_ids}). Javob: columns, rows, efficiency, certificate_eligible, first_place_student_ids va h.k.
export const getClassSummary = (classId, { tests, title } = {}, opts) =>
  get(`/classes/${classId}/summary/`, { tests: tests?.length ? tests.join(',') : '', title: (title ?? '').trim() }, opts);

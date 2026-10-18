import client from './client';
import { get } from './http';

// RUXSATLAR: POST (yaratish) — admin VA teacher; PUT/PATCH/DELETE — FAQAT admin (teacher uchun 403).
// O'qituvchi sahifalari (Bosqich 5) yaratishni ishlatadi, tahrirlash/o'chirish tugmalarini ko'rsatmaydi.
export const listSubjects = (params, opts) => get('/subjects/', params, opts);
export const createSubject = (data) => client.post('/subjects/', data).then((r) => r.data);
export const updateSubject = (id, data) => client.put(`/subjects/${id}/`, data).then((r) => r.data);
// 409 subject_in_use — fanga bog'langan testlar bor.
export const deleteSubject = (id) => client.delete(`/subjects/${id}/`).then((r) => r.data);

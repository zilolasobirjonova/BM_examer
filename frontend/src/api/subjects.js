import client from './client';
import { get } from './http';

export const listSubjects = (params, opts) => get('/subjects/', params, opts);
export const createSubject = (data) => client.post('/subjects/', data).then((r) => r.data);
export const updateSubject = (id, data) => client.put(`/subjects/${id}/`, data).then((r) => r.data);
export const deleteSubject = (id) => client.delete(`/subjects/${id}/`).then((r) => r.data);

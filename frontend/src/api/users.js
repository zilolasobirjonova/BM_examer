import client from './client';
import { get } from './http';

export const listUsers = (params, opts) => get('/users/', params, opts);
export const getUserStats = (opts) => get('/users/stats/', undefined, opts);
export const getUser = (id, opts) => get(`/users/${id}/`, undefined, opts);

// is_active=false va bo'sh satr (masalan, emailni tozalash) YUBORILISHI kerak, shuning uchun cleanParams ishlatilmaydi.
export const updateUser = (id, data) => client.put(`/users/${id}/`, data).then((r) => r.data);
export const deleteUser = (id) => client.delete(`/users/${id}/`).then((r) => r.data);

import { get } from './http';

// Admin uchun faqat o'qish (monitoring).
export const listTests = (params, opts) => get('/tests/', params, opts);
export const getTest = (id, opts) => get(`/tests/${id}/`, undefined, opts);
export const listTestQuestions = (id, params, opts) => get(`/tests/${id}/questions/`, params, opts);

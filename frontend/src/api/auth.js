import client from './client';

// Login/register: Authorization header yuborilmaydi va 401 da refresh urinilmaydi (skipAuth).
export const login = (username, password) =>
  client.post('/auth/login/', { username, password }, { skipAuth: true }).then((r) => r.data);

export const register = (payload) => client.post('/auth/register/', payload, { skipAuth: true }).then((r) => r.data);

export const getProfile = () => client.get('/auth/profile/').then((r) => r.data);

// data — oddiy obyekt (JSON) yoki FormData (avatar yuklash uchun).
export const updateProfile = (data) => client.put('/auth/profile/', data).then((r) => r.data);

export const changePassword = (old_password, new_password) =>
  client.post('/auth/change-password/', { old_password, new_password }).then((r) => r.data);

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import client from './client';
import { deleteNotification, getUnreadCount, listNotifications, markAllNotificationsRead, markNotificationRead } from './notifications';

let seen;
let original;

beforeEach(() => {
  seen = [];
  original = client.defaults.adapter;
  client.defaults.adapter = async (config) => {
    seen.push(config);
    const status = config.method === 'delete' ? 204 : 200;
    return { data: status === 204 ? '' : { ok: true }, status, statusText: 'OK', headers: {}, config, request: {} };
  };
});
afterEach(() => {
  client.defaults.adapter = original;
});

const last = () => seen.at(-1);

describe('notifications API', () => {
  it('listNotifications: GET /notifications/ (bo‘sh parametrlar tashlab yuboriladi)', async () => {
    await listNotifications({ page: 2, page_size: 10, is_read: 'false', extra: '' });
    expect([last().method, last().url]).toEqual(['get', '/notifications/']);
    expect(last().params).toEqual({ page: 2, page_size: 10, is_read: 'false' });
  });
  it('listNotifications AbortSignal uzatadi', async () => {
    const c = new AbortController();
    await listNotifications({}, { signal: c.signal });
    expect(last().signal).toBe(c.signal);
  });
  it('getUnreadCount: GET /notifications/unread-count/', async () => {
    await getUnreadCount();
    expect([last().method, last().url]).toEqual(['get', '/notifications/unread-count/']);
  });
  it('markNotificationRead: POST /notifications/{id}/read/', async () => {
    const r = await markNotificationRead(7);
    expect([last().method, last().url]).toEqual(['post', '/notifications/7/read/']);
    expect(r).toEqual({ ok: true });
  });
  it('markAllNotificationsRead: POST /notifications/read-all/', async () => {
    await markAllNotificationsRead();
    expect([last().method, last().url]).toEqual(['post', '/notifications/read-all/']);
  });
  it('deleteNotification: DELETE /notifications/{id}/ (204 -> undefined)', async () => {
    const r = await deleteNotification(9);
    expect([last().method, last().url]).toEqual(['delete', '/notifications/9/']);
    expect(r).toBeUndefined();
  });
});

import { AxiosError } from 'axios';

/**
 * Test uchun axios adapter. `handler(call)` -> {status, data} qaytaradi (yoki Promise).
 * status >= 400 bo'lsa AxiosError tashlanadi (haqiqiy validateStatus kabi).
 */
export function makeAdapter(handler) {
  const calls = [];
  const adapter = async (config) => {
    const auth = config.headers?.get ? config.headers.get('Authorization') : config.headers?.Authorization;
    const call = {
      method: config.method,
      url: config.url,
      auth: auth || null,
      data: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
    };
    calls.push(call);
    call.timeout = config.timeout;
    const { status = 200, data = {}, headers = {} } = await handler(call);
    const response = { data, status, statusText: String(status), headers, config, request: {} };
    if (status >= 200 && status < 300) return response;
    throw new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, {}, response);
  };
  return { adapter, calls };
}

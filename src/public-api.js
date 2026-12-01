import { publicApiConfig } from '../shared/public-api-config.js';

export class PublicApiError extends Error {
  constructor(status, messages = [], retryAt = 0) {
    super(messages.join('\n'));
    this.status = status;
    this.messages = messages;
    this.retryAt = retryAt;
  }
}
export function retryDeadline(value, now = Date.now()) {
  if (!value) return now + 60000;
  const seconds = Number(value);
  return Number.isFinite(seconds) ? now + Math.max(0, seconds) * 1000 : Math.max(now, Date.parse(value) || now + 60000);
}
export const MAX_CV_BYTES = 5 * 1024 * 1024;
export function validCv(file) {
  return !!file && file.size > 0 && file.size <= MAX_CV_BYTES && /\.(pdf|docx)$/i.test(file.name);
}
export function contactPayload(values, subject, token) {
  const body = { name: values.name.trim(), email: values.email.trim(), subject: subject.trim(), message: values.message.trim() };
  if (values.phone?.trim()) body.phone = values.phone.trim();
  if (token) body.captchaToken = token;
  return body;
}
export function applicationPayload(values, token) {
  const body = new FormData();
  for (const key of ['applicantName', 'email', 'phone', 'coverLetter']) {
    const value = values.get(key)?.trim();
    if (value) body.append(key, value);
  }
  body.append('cv', values.get('cv'));
  if (token) body.append('captchaToken', token);
  return body;
}
export function createPublicApi(config, fetcher = (...args) => fetch(...args)) {
  let retryAt = 0;
  const root = `${config.base}/public/websites/${encodeURIComponent(config.slug)}`;
  async function request(path, { signal, body } = {}) {
    if (Date.now() < retryAt) throw new PublicApiError(429, [], retryAt);
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, 30000);
    try {
      const multipart = body instanceof FormData;
      const response = await fetcher(root + path, {
        method: body ? 'POST' : 'GET', credentials: 'omit', cache: 'no-store', signal: controller.signal,
        ...(body ? { body: multipart ? body : JSON.stringify(body), ...(multipart ? {} : { headers: { 'Content-Type': 'application/json' } }) } : {}),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 429) retryAt = retryDeadline(response.headers.get('Retry-After'));
        const messages = (Array.isArray(json.message) ? json.message : [json.message]).filter(x => typeof x === 'string');
        throw new PublicApiError(response.status, messages, response.status === 429 ? retryAt : 0);
      }
      // Successful HTTP responses acknowledge submission without requiring undocumented fields.
      if (body) return json || {};
      return json;
    } catch (error) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (error instanceof PublicApiError) throw error;
      throw new PublicApiError(0);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
  const jobPath = id => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new PublicApiError(404);
    return `/jobs/${encodeURIComponent(id)}`;
  };
  return {
    list: async (page, signal) => {
      const result = await request(`/jobs?page=${page}&limit=20`, { signal });
      if (!Array.isArray(result.data) || !Number.isInteger(result.total) || result.total < 0 || !Number.isInteger(result.page) || result.page < 1 || !Number.isInteger(result.limit) || result.limit < 1) throw new PublicApiError(502);
      return result;
    },
    job: (id, signal) => request(jobPath(id), { signal }),
    contact: body => request('/contact', { body }),
    apply: (id, body) => request(`${jobPath(id)}/apply`, { body }),
  };
}
let config, configurationError;
try { config = publicApiConfig(import.meta.env || {}, import.meta.env?.PROD); } catch (error) { configurationError = error; }
export const publicConfig = config;
export const apiConfigurationError = configurationError;
export const publicApi = config ? createPublicApi(config) : null;

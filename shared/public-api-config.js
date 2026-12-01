export function publicApiConfig(env = {}, production = false) {
  const base = (env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  const slug = (env.VITE_WEBSITE_SLUG || '').trim();
  if (!base || !slug) throw new Error('Set VITE_API_URL and the registered VITE_WEBSITE_SLUG.');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100) throw new Error('Invalid VITE_WEBSITE_SLUG.');
  let url;
  try { url = new URL(base); } catch { throw new Error('VITE_API_URL must be an absolute URL.'); }
  const local = /^(localhost|127\.|0\.|\[::1\])/.test(url.hostname) || url.hostname.endsWith('.localhost');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash ||
      (production && (url.protocol !== 'https:' || local))) {
    throw new Error('Production VITE_API_URL must use a deployed HTTPS backend, never localhost.');
  }
  return { base, slug, captchaEnabled: env.VITE_TURNSTILE_ENABLED === 'true' || !!env.VITE_TURNSTILE_SITE_KEY?.trim(), siteKey: (env.VITE_TURNSTILE_SITE_KEY || '').trim() };
}

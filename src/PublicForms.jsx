import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { publicApi, publicConfig, PublicApiError, contactPayload, applicationPayload, validCv } from './public-api.js';
import { publicCopy } from './public-copy.js';
import Turnstile from './Turnstile.jsx';
import './public-integration.css';

export function useRetryWait(error) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!error?.retryAt) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [error]);
  return Math.max(0, Math.ceil(((error?.retryAt || 0) - now) / 1000));
}
export function ApiError({ error, lang, job = false }) {
  const c = publicCopy[lang];
  const wait = useRetryWait(error);
  if (!error) return null;
  const key = ({ 0:'network', 400:'invalid', 404:job ? 'unavailable' : 'configuration', 410:'unavailable', 413:'large', 429:'limited', config:'configuration', cv:'fileError', captcha:'captcha' })[error.status] || 'server';
  const captcha = error.messages?.some(text => /captcha|hostname/i.test(text));
  return <div className="form-error public-error" role="alert"><p>{c[key]}</p>{captcha && <p>{c.captchaConfig}</p>}{error.status === 400 && error.messages?.length > 0 && <ul>{error.messages.map((message, i) => <li key={i}>{message}</li>)}</ul>}{wait > 0 && <p>{c.wait}: {wait}s</p>}</div>;
}
function useSubmission() {
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(null);
  const [error, setError] = useState(null);
  const [token, setToken] = useState('');
  const [resetVersion, setResetVersion] = useState(0);
  const wait = useRetryWait(error);
  async function send(operation) {
    if (lock.current || wait) return;
    lock.current = true; setPending(true); setError(null);
    try {
      if (!publicApi) throw new PublicApiError('config');
      if (publicConfig.captchaEnabled && !publicConfig.siteKey) throw new PublicApiError('config');
      if (publicConfig.captchaEnabled && !token) throw new PublicApiError('captcha');
      setSuccess(await operation(token));
    } catch (e) { setError(e); }
    finally { setToken(''); setResetVersion(v => v + 1); lock.current = false; setPending(false); }
  }
  return { pending, success, error, token, setToken, resetVersion, wait, send };
}

export function PublicContactForm({ t, lang, LocalLink }) {
  const c = publicCopy[lang];
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const initialService = params.get('service') || '';
  const [service, setService] = useState(['0','1','2','3','4','shop','careers'].includes(initialService) ? initialService : '');
  const submission = useSubmission();
  const selectedService = t.serviceTitles[Number(service)] || (service === 'careers' ? t.nav[6] : service === 'shop' ? t.nav[5] : t.quote);
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (values.website) return;
    await submission.send(token => {
      // Preserve the existing company/service/location inputs inside the allowed message.
      const message = [values.message.trim(), values.company.trim() && `${t.form.company}: ${values.company.trim()}`, values.location.trim() && `${t.form.location}: ${values.location.trim()}`].filter(Boolean).join('\n\n');
      if (!values.name.trim() || !values.message.trim() || message.length > 10000) throw new PublicApiError(400);
      return publicApi.contact(contactPayload({ ...values, message }, `Williams Facility Services — ${selectedService}`.slice(0, 200), token));
    });
  }
  if (submission.success) return <div className="success-panel" role="status"><h2>{t.form.success}</h2><LocalLink className="button" to="">{t.back}</LocalLink></div>;
  return <form className="inquiry-form public-form" onSubmit={submit} aria-busy={submission.pending}>
    <div className="form-heading"><h2>{t.quote}</h2><span>{t.form.reference}</span></div><p className="fine-print">{t.form.required}</p>
    <fieldset disabled={submission.pending}>
      <div className="form-grid"><label>{t.form.name} *<input name="name" autoComplete="name" required maxLength={120}/></label><label>{t.form.company}<input name="company" autoComplete="organization" maxLength={160}/></label><label>{t.form.email} *<input name="email" type="email" autoComplete="email" required maxLength={254}/></label><label>{t.form.phone}<input name="phone" type="tel" autoComplete="tel" maxLength={40}/></label></div>
      <div className="form-grid"><label>{t.form.service} *<select name="service" required value={service} onChange={e => setService(e.target.value)}><option value="">{t.form.choose}</option>{t.serviceTitles.map((title, i) => <option value={i} key={i}>{title}</option>)}<option value="shop">{t.nav[5]}</option><option value="careers">{t.nav[6]}</option></select></label><label>{t.form.location}<input name="location" autoComplete="postal-code" maxLength={160}/></label></div>
      <label>{t.form.message} *<textarea name="message" rows={5} maxLength={10000} required placeholder={t.form.messagePlaceholder} defaultValue={params.has('industry') && t.industries[Number(params.get('industry'))] ? `${t.industries[Number(params.get('industry'))]}: ` : ''}/></label>
      <div className="honeypot" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
      <label className="consent"><input type="checkbox" required/><span>{t.form.consent} <LocalLink to="privacy">{t.legal[1]}</LocalLink></span></label>
    </fieldset>
    <Turnstile action="contact" lang={lang} copy={c} onToken={submission.setToken} resetVersion={submission.resetVersion}/>
    <ApiError error={submission.error || (!publicApi ? { status:'config' } : null)} lang={lang}/>
    <button className="button form-submit" disabled={!publicApi || submission.pending || submission.wait > 0 || (publicConfig?.captchaEnabled && !submission.token)}>{submission.pending ? t.form.sending : t.form.submit}</button>
  </form>;
}

export function ApplicationForm({ jobId, t, lang, LocalLink }) {
  const c = publicCopy[lang];
  const s = useSubmission();
  const [fileError, setFileError] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    await s.send(token => {
      if (!validCv(values.get('cv'))) { setFileError(true); throw new PublicApiError('cv'); }
      if (!values.get('applicantName').trim()) throw new PublicApiError(400);
      return publicApi.apply(jobId, applicationPayload(values, token));
    });
  }
  if (s.success) return <div className="success-panel" role="status"><h2>{c.success}</h2><LocalLink className="button" to="careers">{c.jobs}</LocalLink></div>;
  return <form className="inquiry-form public-form" onSubmit={submit} aria-busy={s.pending}>
    <h2>{c.apply}</h2><p className="fine-print">{t.form.required}</p>
    <fieldset disabled={s.pending}>
      <label>{t.form.name} *<input name="applicantName" required maxLength={120} autoComplete="name"/></label>
      <label>{t.form.email} *<input name="email" type="email" required maxLength={254} autoComplete="email"/></label>
      <label>{t.form.phone}<input name="phone" type="tel" maxLength={40} autoComplete="tel"/></label>
      <label>{c.cover}<textarea name="coverLetter" maxLength={10000} rows={6}/></label>
      <label>{c.cv} *<input name="cv" type="file" required accept=".pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" aria-describedby="cv-help cv-error" aria-invalid={fileError} onChange={e => { const invalid = !validCv(e.target.files?.[0]); setFileError(invalid); e.target.setCustomValidity(invalid ? c.fileError : ''); }}/></label>
      <small id="cv-help">{c.fileHelp}</small><span id="cv-error" role={fileError ? 'alert' : undefined}>{fileError ? c.fileError : ''}</span>
      <label className="consent"><input type="checkbox" required/><span>{t.form.consent} <LocalLink to="privacy">{t.legal[1]}</LocalLink></span></label>
    </fieldset>
    <Turnstile action="apply" lang={lang} copy={c} onToken={s.setToken} resetVersion={s.resetVersion}/>
    <ApiError error={s.error} lang={lang} job/>
    <button className="button form-submit" disabled={!publicApi || s.pending || s.wait > 0 || [404, 410].includes(s.error?.status) || (publicConfig?.captchaEnabled && !s.token)}>{s.pending ? t.form.sending : c.apply}</button>
  </form>;
}

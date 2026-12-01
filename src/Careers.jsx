import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { publicApi, PublicApiError } from './public-api.js';
import { publicCopy, employmentLabel } from './public-copy.js';
import { ApiError, ApplicationForm, useRetryWait } from './PublicForms.jsx';
import { modernContent } from './modern-content.js';

function useJobsResource(id, page) {
  const [state, setState] = useState({ loading:true });
  const [revision, setRevision] = useState(0);
  const key = `${id || ''}:${page}:${revision}`;
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading:true, key });
    (async () => {
      try {
        if (!publicApi) throw new PublicApiError('config');
        const data = id ? await publicApi.job(id, controller.signal) : await publicApi.list(page, controller.signal);
        if (!controller.signal.aborted) setState({ data, key });
      } catch (error) { if (!controller.signal.aborted) setState({ error, key }); }
    })();
    return () => controller.abort();
  }, [id, page, revision, key]);
  return { ...(state.key === key ? state : { loading:true }), retry: () => setRevision(v => v + 1) };
}
function JobMeta({ job, lang }) {
  return <div className="job-meta">{[job.department, job.location, employmentLabel(job.employmentType, publicCopy[lang]), job.salaryRange].filter(Boolean).map((value, i) => <span key={i}>{value}</span>)}</div>;
}
function ResourceState({ state, lang, job = false }) {
  const wait = useRetryWait(state.error);
  if (state.loading) return <p className="catalog-message" role="status">{modernContent[lang].loading}</p>;
  if (!state.error) return null;
  return <div><ApiError error={state.error} lang={lang} job={job}/>{state.error.status !== 'config' && <button className="button" onClick={state.retry} disabled={wait > 0}>{modernContent[lang].retry}</button>}</div>;
}
export function CareersListing({ t, lang, PageIntro, LocalLink }) {
  const [params, setParams] = useSearchParams();
  const value = Number(params.get('page') || 1);
  const page = Number.isSafeInteger(value) && value > 0 ? value : 1;
  const state = useJobsResource(null, page);
  const c = publicCopy[lang];
  const pages = Math.max(1, Math.ceil((state.data?.total || 0) / (state.data?.limit || 20)));
  function go(next) { setParams({ page: String(next) }); }
  return <><PageIntro label={t.nav[6]} title={t.careersTitle} text={c.jobs} image="/images/cleaning.svg"/>
    <section className="section"><div className="container careers-content"><h2>{c.jobs}</h2><ResourceState state={state} lang={lang}/>
      {state.data && <>{state.data.data.length ? <div className="job-list">{state.data.data.map(job => <article className="job-card" key={job.id}><h3>{job.title}</h3><JobMeta job={job} lang={lang}/><LocalLink className="button" to={`careers/${encodeURIComponent(job.id)}`}>{c.details}</LocalLink></article>)}</div> : <p role="status">{c.empty}</p>}
      {(pages > 1 || page > 1) && <nav className="jobs-pagination" aria-label={c.jobs}><button className="button" disabled={page <= 1} onClick={() => go(Math.max(1, page - 1))}>{c.previous}</button><span aria-live="polite">{page} / {pages}</span><button className="button" disabled={page >= pages} onClick={() => go(page + 1)}>{c.next}</button></nav>}</>}
    </div></section></>;
}
export function JobDetails({ t, lang, PageIntro, LocalLink }) {
  const { jobId } = useParams();
  const state = useJobsResource(jobId, 1);
  const c = publicCopy[lang];
  return <><PageIntro label={t.nav[6]} title={state.data?.title || c.jobs}/><section className="section"><div className="container careers-content"><LocalLink className="text-link" to="careers">{c.jobs}</LocalLink><ResourceState state={state} lang={lang} job/>
    {state.data && <div className="job-detail-grid"><article className="job-description"><JobMeta job={state.data} lang={lang}/>{state.data.description && <><h2>{c.description}</h2><p>{state.data.description}</p></>}{state.data.requirements && <><h2>{c.requirements}</h2><p>{state.data.requirements}</p></>}</article><ApplicationForm key={jobId} jobId={jobId} t={t} lang={lang} LocalLink={LocalLink}/></div>}
    </div></section></>;
}

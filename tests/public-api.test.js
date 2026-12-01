import test from 'node:test';
import assert from 'node:assert/strict';
import { publicApiConfig } from '../shared/public-api-config.js';
import { createPublicApi, contactPayload, applicationPayload, validCv, retryDeadline, MAX_CV_BYTES } from '../src/public-api.js';
import { publicCopy } from '../src/public-copy.js';
import { languages } from '../shared/languages.js';

const config = { base:'https://backend.example/api', slug:'williams-test' };
const uuid = 'b30e4133-3333-4444-8888-aabbccddeeff';
const response = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
test('public configuration is fixed and production rejects local/insecure URLs', () => {
  for (const base of ['http://localhost:3002/api', 'https://localhost/api', 'https://127.0.0.1/api', 'http://backend.example/api', 'https://user:pass@backend.example/api']) {
    assert.throws(() => publicApiConfig({ VITE_API_URL:base, VITE_WEBSITE_SLUG:'williams' }, true));
  }
  assert.throws(() => publicApiConfig({ VITE_API_URL:config.base }));
  assert.throws(() => publicApiConfig({ VITE_API_URL:config.base, VITE_WEBSITE_SLUG:'../other' }));
  assert.equal(publicApiConfig({ VITE_API_URL:config.base+'/', VITE_WEBSITE_SLUG:'williams' }, true).base, config.base);
});
test('jobs use the fixed website and UUID, with pagination and no credentials', async () => {
  const calls=[];
  const api=createPublicApi(config, async (url, options) => { calls.push({url, options}); return response(url.includes('?') ? { data:[], total:0, page:2, limit:20 } : {id:uuid}); });
  await api.list(2); await api.job(uuid);
  assert.equal(calls[0].url, `${config.base}/public/websites/williams-test/jobs?page=2&limit=20`);
  assert.equal(calls[1].url, `${config.base}/public/websites/williams-test/jobs/${uuid}`);
  assert.equal(calls[0].options.credentials, 'omit');
  assert.throws(() => api.job('job-slug'), e => e.status === 404);
});
test('contact strips unknown fields, trims values, and posts exactly once', async () => {
  const payload=contactPayload({ name:' Test ', email:' test@example.com ', phone:' 123 ', message:' Hello ', company:'x', consent:true, websiteId:'bad' }, ' Subject ', 'token');
  assert.deepEqual(payload, {name:'Test',email:'test@example.com',phone:'123',message:'Hello',subject:'Subject',captchaToken:'token'});
  let calls=0;
  const api=createPublicApi(config, async (_, options) => { calls++; assert.equal(options.headers['Content-Type'],'application/json'); assert.deepEqual(JSON.parse(options.body),payload); return response({id:'contact-id',message:'Submission received'},201); });
  assert.equal((await api.contact(payload)).id,'contact-id'); assert.equal(calls,1);
});
test('application sends exact multipart fields with browser-generated boundary', async () => {
  const values=new FormData(); values.set('applicantName',' Applicant ');values.set('email','test@example.com');values.set('coverLetter','Letter');values.set('cv',new Blob(['%PDF-1.4']), 'cv.pdf');values.set('consent','on');values.set('websiteId','bad');
  const payload=applicationPayload(values,'captcha');
  assert.deepEqual([...payload.keys()].sort(),['applicantName','email','coverLetter','cv','captchaToken'].sort());
  const api=createPublicApi(config,async (url,options) => { assert.ok(url.endsWith(`/${uuid}/apply`));assert.equal(options.headers,undefined);assert.ok(options.body instanceof FormData);return response({id:'application-id'},201); });
  assert.equal((await api.apply(uuid,payload)).id,'application-id');
});
test('CV accepts supported extensions up to exactly 5 MiB and rejects empty/oversize files', () => {
  for (const name of ['cv.pdf','cv.DOCX','cv.docx']) assert.ok(validCv({name,size:MAX_CV_BYTES}));
  for (const file of [null,{name:'cv.doc',size:1},{name:'cv.exe',size:1},{name:'cv.pdf',size:0},{name:'cv.pdf',size:MAX_CV_BYTES+1}]) assert.equal(validCv(file),false);
});
test('validation arrays/strings and all failure statuses are retained without POST retries', async () => {
  for (const status of [400,404,413,429,500]) {
    for (const message of ['Validation failed',['name is required','email must be an email']]) {
      let count=0;const api=createPublicApi(config,async () => {count++;return response({message},status);});
      await assert.rejects(api.contact({}),error => error.status===status && error.messages.length===(Array.isArray(message)?2:1));assert.equal(count,1);
    }
  }
});
test('rate limits honor seconds and HTTP-date Retry-After across subsequent requests',async () => {
  assert.equal(retryDeadline('12',1000),13000);
  assert.equal(retryDeadline('Thu, 01 Jan 1970 00:01:00 GMT',1000),60000);
  let calls=0;const api=createPublicApi(config,async()=>{calls++;return response({},429,{'Retry-After':'120'});});
  await assert.rejects(api.list(1),e=>e.status===429 && e.retryAt>Date.now()+119000);
  await assert.rejects(api.contact({}),e=>e.status===429);assert.equal(calls,1);
});
test('network failures and malformed successes are not reported as successful submissions',async () => {
  await assert.rejects(createPublicApi(config,async()=>{throw new TypeError('fetch failed');}).contact({}),e=>e.status===0);
  assert.deepEqual(await createPublicApi(config,async()=>response({message:'Received'},200)).contact({}), {message:'Received'});
  await assert.rejects(createPublicApi(config,async()=>response({})).list(1),e=>e.status===502);
});
test('new public UI strings exist in every supported language',()=>{
  const keys=Object.keys(publicCopy.en);
  for(const lang of languages)for(const key of keys)assert.ok(typeof publicCopy[lang]?.[key]==='string' && publicCopy[lang][key].trim(),`${lang}.${key}`);
});

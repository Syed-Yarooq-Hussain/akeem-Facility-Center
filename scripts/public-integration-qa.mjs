import { createServer } from 'vite';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

// Isolated QA configuration and intercepted responses; no real submissions.
const base = 'http://127.0.0.1:5180';
const api = 'https://public-api.test/api/public/websites/qa-site';
const server = await createServer({ server:{ host:'127.0.0.1', port:5180, strictPort:true }, define:{
  'import.meta.env.VITE_API_URL':JSON.stringify('https://public-api.test/api'),
  'import.meta.env.VITE_WEBSITE_SLUG':JSON.stringify('qa-site'),
  'import.meta.env.VITE_TURNSTILE_SITE_KEY':JSON.stringify('qa-public-site-key'),
} });
await server.listen();
const browser = await chromium.launch({ channel:'chrome', headless:true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const jobId = 'b30e4133-3333-4444-8888-aabbccddeeff';
const job = { id:jobId, slug:'not-the-api-id', title:'Cleaning specialist', department:'Operations', location:'Hamburg', employmentType:'FullTime', salaryRange:'€30,000–€40,000', description:'First line\n<img src=x onerror=alert(1)>', requirements:'Care and reliability\nTeamwork' };
let mode = 'jobs', contacts = [], applications = [], getCount = 0;
await page.route('**/api/products', route => route.fulfill({json:{products:[],source:'live'}}));
await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', route => route.fulfill({contentType:'application/javascript',body:`
  window.challengeRenders=[]; window.challengeRemovals=[];
  window.turnstile={render(el,options){const id=window.challengeRenders.length;window.challengeRenders.push(options.action);setTimeout(()=>options.callback('qa-token-'+id),30);return id;},remove(id){window.challengeRemovals.push(id);}};
`}));
await page.route(`${api}/**`, async route => {
  const request = route.request(); const url = new URL(request.url());
  if (request.method() === 'POST') {
    if (url.pathname.endsWith('/contact')) {
      contacts.push(request.postDataJSON());
      if (mode === 'rate') return route.fulfill({status:429,headers:{'Retry-After':'2','Access-Control-Expose-Headers':'Retry-After'},json:{message:'Too many requests'}});
      if (mode === 'invalid') return route.fulfill({status:400,json:{message:['name is required','CAPTCHA verification failed']}});
      await new Promise(resolve=>setTimeout(resolve,300));
      return route.fulfill({status:201,json:{id:'contact',message:'Submission received'}});
    }
    applications.push({body:request.postDataBuffer().toString(),type:request.headers()['content-type'],url:request.url()});
    return route.fulfill({status:201,json:{id:'application',message:'Application received'}});
  }
  getCount++;
  if (mode === 'closed') return route.fulfill({status:404,json:{message:'Job not found'}});
  if (mode === 'failure') return route.fulfill({status:500,json:{message:'Unavailable'}});
  if (url.pathname.endsWith('/jobs')) {
    await new Promise(resolve=>setTimeout(resolve,200));
    const second=url.searchParams.get('page')==='2';
    return route.fulfill({json:{data:mode==='empty'?[]:[{...job,title:second?'Second page role':job.title}],total:mode==='empty'?0:21,page:second?2:1,limit:20}});
  }
  return route.fulfill({json:job});
});
try {
  await mkdir('test-results',{recursive:true});
  await page.goto(base+'/en/careers');
  await page.getByRole('heading',{name:job.title}).waitFor();
  assert.ok(await page.getByText(job.salaryRange,{exact:true}).isVisible());
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('heading',{name:'Second page role'}).waitFor();
  await page.getByRole('button',{name:'Previous',exact:true}).click();
  await page.getByRole('heading',{name:job.title}).waitFor();
  await page.getByRole('link',{name:'View position',exact:true}).click();
  await page.locator('input[name=cv]').waitFor();
  assert.ok(page.url().endsWith(jobId));
  assert.equal(await page.locator('.job-description img').count(),0);
  assert.ok((await page.locator('.job-description').textContent()).includes('<img src=x'));
  const form = page.locator('form.public-form');
  await form.locator('[name=applicantName]').fill('QA Applicant');
  await form.locator('[name=email]').fill('qa@example.com');
  await form.locator('[name=coverLetter]').fill('QA cover letter');
  await form.locator('[type=checkbox]').check();
  await form.locator('[name=cv]').setInputFiles({name:'bad.exe',mimeType:'application/octet-stream',buffer:Buffer.from('bad')});
  assert.equal(await form.locator('[name=cv]').getAttribute('aria-invalid'),'true');
  await form.locator('[name=cv]').setInputFiles({name:'cv.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nQA')});
  await form.locator('button[type=submit],button.form-submit').click();
  await page.getByText('Your application has been received.',{exact:true}).waitFor();
  assert.equal(applications.length,1);assert.match(applications[0].type,/multipart\/form-data; boundary=/);
  for(const field of ['applicantName','email','coverLetter','cv','captchaToken'])assert.ok(applications[0].body.includes(`name="${field}"`));
  assert.ok(!applications[0].body.includes('name="consent"'));assert.ok(applications[0].url.endsWith(`${jobId}/apply`));
  mode='closed';await page.goto(base+`/en/careers/${jobId}`);
  await page.getByText('This position is closed, expired or unavailable.',{exact:true}).waitFor();
  assert.equal(await page.locator('form.public-form').count(),0);
  mode='empty';await page.goto(base+'/en/careers');await page.getByText('There are currently no open positions.',{exact:true}).waitFor();
  mode='failure';await page.goto(base+'/en/careers');await page.locator('.public-error').waitFor();
  mode='jobs';await page.locator('.careers-content button').click();await page.getByRole('heading',{name:job.title}).waitFor();
  for(const width of [1440,390,320]) {
    await page.setViewportSize({width,height:900});await page.goto(base+'/de/careers');await page.locator('.job-card').waitFor();
    if(width<600){
      await page.locator('.menu-toggle').click();
      assert.ok(await page.locator('.desktop-nav.mobile-open a[href="/de/careers"]').isVisible());
      assert.equal(await page.locator('.desktop-nav.mobile-open').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
      await page.locator('.menu-toggle').click();
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`jobs overflow ${width}`);
    await page.screenshot({path:`test-results/careers-${width}.png`});
    await page.goto(base+`/de/careers/${jobId}`);await page.locator('input[name=cv]').waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`details overflow ${width}`);
  }
  await page.goto(base+'/en/contact');
  const contact=page.locator('form.public-form');
  await contact.locator('[name=name]').fill('QA Contact');await contact.locator('[name=email]').fill('qa@example.com');await contact.locator('[name=service]').selectOption('0');await contact.locator('[name=company]').fill('Example Company');await contact.locator('[name=location]').fill('Hamburg');await contact.locator('[name=message]').fill('QA message');await contact.locator('[type=checkbox]').check();
  mode='invalid';await contact.locator('.form-submit').click();await page.getByText('name is required',{exact:true}).waitFor();
  await page.waitForFunction(()=>window.challengeRemovals.length>0 && window.challengeRenders.length>1);
  mode='rate';await contact.locator('.form-submit').click();await page.getByText('Too many requests. Please wait before trying again.',{exact:true}).waitFor();
  assert.equal(await contact.locator('.form-submit').isDisabled(),true);
  mode='jobs';await contact.locator('.form-submit').click();await page.locator('.success-panel').waitFor();
  assert.equal(contacts.length,3);
  assert.deepEqual(Object.keys(contacts[2]).sort(),['name','email','subject','message','captchaToken'].sort());
  assert.ok(contacts[2].message.includes('Example Company'));assert.ok(contacts[2].message.includes('Hamburg'));
  assert.ok(contacts[2].subject.startsWith('Williams Facility Services'));
  assert.ok(getCount>=8);assert.deepEqual(errors,[]);
  console.log('PASS: jobs/pagination/retry/empty/404, UUID details, safe text, responsive layouts, multipart upload, contact allowlist, validation arrays, rate limiting and CAPTCHA reset.');
} finally { await browser.close(); await server.close(); }

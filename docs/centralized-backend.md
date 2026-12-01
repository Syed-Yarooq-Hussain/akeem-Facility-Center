# Public contact and careers integration

The existing Vite/React application uses React Router language-prefixed routes and its existing CSS. Navbar and footer both link to Careers. Jobs are on a dedicated page, separate from Contact.

## Routes

- /careers redirects using the existing language selection to /de/careers (or the saved language).
- /careers/:jobId similarly resolves to /:lang/careers/:jobId.
- /:lang/contact uses the public contact API; the home contact form shares it.
- All 12 existing UI languages are preserved. Job content comes from the backend.

## Public build configuration

VITE_API_URL=https://api.akeem-group.com/api
VITE_WEBSITE_SLUG=williamsfacility
VITE_TURNSTILE_ENABLED=false
VITE_TURNSTILE_SITE_KEY=

These defaults are in .env.development and .env.production; hosting environment overrides them. Rebuild after changing values. No backend credentials belong in VITE_* variables.

Turnstile enablement could not be determined with read-only jobs requests. The public site key was not supplied. If the backend enables CAPTCHA, set VITE_TURNSTILE_ENABLED=true and supply VITE_TURNSTILE_SITE_KEY. Missing keys block submission when enabled. Providing a key also enables CAPTCHA. Actions are contact/apply; tokens expire/reset after attempts. No bypass or fabricated production tokens are used.

## Requests

The shared src/public-api.js sends credential-free requests to /public/websites/williamsfacility. Contact sends only name, email, optional phone, subject, message and optional captchaToken. Existing company/location values are incorporated into message. Application uses the actual UUID and FormData with applicantName, email, optional phone/coverLetter, required cv and optional captchaToken. The browser sets multipart Content-Type. Only PDF/DOCX up to 5 MiB are accepted; backend file-content validation remains required.

Forms guard duplicate submissions synchronously, retain inputs on failure and clear them by replacing the form with confirmation only after HTTP success. No automatic POST retries. GET requests support cancellation, loading/error/empty states, pagination and retry. Missing/closed HTTP 404/410 detail responses show unavailable status. Optional detail sections are hidden when absent; descriptions are rendered as text.

## Verification and remaining setup

Read-only live GET on 2026-12-01 returned HTTP 200 with {data:[],total:0,page:1,limit:20}. Access-Control-Allow-Origin matched http://localhost:5173. No live contact/application submissions were made.

No published job UUID was available, so live detail field shape and successful applications could not be verified. Existing field mappings (id/title/department/location/employmentType/salaryRange/description/requirements) are retained from the existing implementation, not claimed as live-verified. Publish a real job to verify these mappings against its GET response.

Allow the exact deployed frontend origin in backend CORS_ORIGINS (canonical site: https://www.williamsfacility.com). If Vite uses another origin/port, allow that exact origin too. Never use no-cors. Expose Retry-After to clients for accurate throttling feedback.

Run npm test, npm run test:seo, npm run build and npm run test:public:browser. Browser QA intercepts all public API submissions and CAPTCHA with isolated test fixtures, never live writes. Fixtures are not production jobs. Existing shop/order/admin integration is unchanged.

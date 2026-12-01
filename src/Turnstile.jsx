import { useEffect, useRef, useState } from 'react';
import { publicConfig } from './public-api.js';

let scriptPromise;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => fail(), 15000);
    function fail() { clearTimeout(timer); script.remove(); scriptPromise = null; reject(new Error('Turnstile unavailable')); }
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => { clearTimeout(timer); window.turnstile ? resolve(window.turnstile) : fail(); };
    script.onerror = fail;
    document.head.append(script);
  });
  return scriptPromise;
}

export default function Turnstile({ action, lang, onToken, resetVersion, copy }) {
  const container = useRef(null);
  const [failed, setFailed] = useState(false);
  const key = publicConfig?.siteKey;
  useEffect(() => {
    if (!key) return;
    let disposed = false, widget, api;
    setFailed(false);
    onToken('');
    loadTurnstile().then(value => {
      if (disposed) return;
      api = value;
      widget = api.render(container.current, {
        sitekey: key, action, language: lang, size: 'flexible', 'response-field': false,
        callback: token => { if (!disposed) { setFailed(false); onToken(token); } },
        'expired-callback': () => { if (!disposed) onToken(''); },
        'timeout-callback': () => { if (!disposed) { onToken(''); setFailed(true); } },
        'error-callback': () => { if (!disposed) { onToken(''); setFailed(true); } },
      });
    }).catch(() => { if (!disposed) setFailed(true); });
    // Removing and recreating the challenge resets single-use tokens after every attempt.
    return () => { disposed = true; if (widget !== undefined) api?.remove(widget); };
  }, [key, action, lang, onToken, resetVersion]);
  if (!key) return publicConfig?.captchaEnabled ? <p role="alert">{copy.configuration}</p> : null;
  return <div className="public-captcha"><div ref={container}/>{failed && <p role="alert">{copy.captchaConfig}</p>}<p className="fine-print">{copy.captcha}</p></div>;
}

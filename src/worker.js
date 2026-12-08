const maxBodySize = 16000;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const uuidPattern = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const messages = {
  sent: 'Thanks. Your demo request was received.',
  invalid: 'Please check your details and try again.',
  unavailable: 'Your request could not be confirmed. Try again or email info@digikore.com.',
};
const sharedHeaders = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };

function respond(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { ...sharedHeaders, 'Cache-Control': 'no-store', ...headers } });
}

function formError(request, error, status, query = 'invalid') {
  return request.headers.get('Accept')?.includes('application/json') ?
    respond({ error }, status) : redirectToForm(request, query);
}

function redirectToForm(request, status) {
  const destination = new URL('/?demo=' + status + '#demo', request.url);
  return new Response(null, { status: 303, headers: { Location: destination.href, 'Cache-Control': 'no-store' } });
}

async function bodyText(request) {
  if (!request.body) return '';
  if (Number(request.headers.get('Content-Length')) > maxBodySize) throw new RangeError('Payload too large');
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > maxBodySize) {
        await reader.cancel();
        throw new RangeError('Payload too large');
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function formValues(data) {
  const clean = (key) => typeof data?.[key] === 'string' ? data[key].trim() : '';
  return {
    name: clean('name'),
    company: clean('company'),
    email: clean('email').toLowerCase(),
    message: clean('message'),
    website: clean('website'),
    requestId: clean('requestId'),
  };
}

async function receiveInquiry(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if ((origin && origin !== url.origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return respond({ error: 'Please submit this request from the Pipelix website.' }, 403);
  }

  const contentType = request.headers.get('Content-Type')?.split(';')[0];
  if (!['application/json', 'application/x-www-form-urlencoded'].includes(contentType)) {
    return formError(request, messages.invalid, 415);
  }

  let fields;
  try {
    const body = await bodyText(request);
    fields = formValues(contentType === 'application/json' ? JSON.parse(body) : Object.fromEntries(new URLSearchParams(body)));
  } catch (error) {
    return formError(request, messages.invalid, error instanceof RangeError ? 413 : 400);
  }

  const { name, company, email, message, website, requestId } = fields;
  const success = () => contentType === 'application/json' ? respond({ ok: true }) : redirectToForm(request, 'sent');
  if (website) return success();
  if (!name || name.length > 100 || !company || company.length > 160 ||
      !emailPattern.test(email) || email.length > 254 || message.length > 2000 ||
      requestId && !uuidPattern.test(requestId)) {
    return formError(request, messages.invalid, 400);
  }

  if (!env.DB) return formError(request, messages.unavailable, 503, 'unavailable');
  try {
    const id = requestId || crypto.randomUUID();
    const result = await env.DB.prepare(`INSERT OR IGNORE INTO demo_inquiries (id, name, company, email, message)
      SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM demo_inquiries
        WHERE email = ? AND created_at > datetime('now', '-10 minutes')) < 3`)
      .bind(id, name, company, email, message, email).run();
    if (!result.meta.changes) {
      const existing = await env.DB.prepare('SELECT id FROM demo_inquiries WHERE id = ? AND email = ?').bind(id, email).first();
      if (!existing) return formError(request, 'Please wait a few minutes before sending another request.', 429);
    }
    return success();
  } catch {
    console.error('Pipelix inquiry storage failed.');
    return formError(request, messages.unavailable, 503, 'unavailable');
  }
}

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    if (url.pathname === '/api/inquiries') {
      if (request.method !== 'POST') return respond({ error: 'Method not allowed' }, 405, { Allow: 'POST' });
      return receiveInquiry(request, env);
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });

    if (url.pathname === '/') {
      const status = url.searchParams.get('demo');
      const message = Object.hasOwn(messages, status) ? messages[status] : '';
      let html = pageSource;
      if (message) {
        html = html.replace('class="form-message" id="form-message" role="status" aria-live="polite" hidden></p>',
          `class="form-message${status === 'sent' ? '' : ' error'}" id="form-message" role="status" aria-live="polite">${message}</p>`);
      }
      return new Response(request.method === 'HEAD' ? null : html, {
        headers: {
          ...sharedHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Content-Security-Policy': "default-src 'self'; style-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'; object-src 'none'",
        },
      });
    }

    const asset = Object.hasOwn(siteAssets, url.pathname) ? siteAssets[url.pathname] : null;
    if (!asset) return new Response('Not found', { status: 404, headers: { ...sharedHeaders, 'Content-Type': 'text/plain; charset=utf-8' } });
    const [contentType, data] = asset;
    const payload = request.method === 'HEAD' ? null : Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
    return new Response(payload, { headers: { ...sharedHeaders, 'Content-Type': contentType, 'Cache-Control': 'public, max-age=3600' } });
  },
};

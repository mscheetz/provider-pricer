/**
 * Local pricing fetch proxy.
 *
 * The browser cannot read cross-origin pricing pages that do not send CORS
 * headers. `npm start` runs this process and the Angular dev server forwards
 * `/pricing-proxy/*` here, so auto-import works for those sites during local use.
 */
import { createServer } from 'node:http';

const PORT = Number(process.env.PRICING_PROXY_PORT || 8787);
const MAX_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 25_000;
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';

function isPrivateHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal') ||
    host.endsWith('.local')
  ) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  if (/^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return true;
  if (/^fc|^fd|^fe80:/i.test(host)) return true;
  return false;
}

function corsHeaders() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'Accept, Content-Type',
    'cache-control': 'no-store',
  };
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    ...corsHeaders(),
    'content-type': 'application/json; charset=utf-8',
    'x-pricing-proxy': 'local',
  });
  response.end(JSON.stringify(payload));
}

async function fetchPricing(target, response) {
  let url;
  try {
    url = new URL(target);
  } catch {
    sendJson(response, 400, { error: 'Invalid pricing URL.' });
    return;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    sendJson(response, 400, { error: 'Only HTTP and HTTPS URLs are supported.' });
    return;
  }
  if (isPrivateHost(url.hostname)) {
    sendJson(response, 400, { error: 'Private and local addresses are not allowed.' });
    return;
  }

  try {
    const upstream = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Accept:
          'application/json,text/html;q=0.9,application/xhtml+xml;q=0.8,*/*;q=0.7',
        'User-Agent': USER_AGENT,
      },
    });

    const declared = Number(upstream.headers.get('content-length') || 0);
    if (declared > MAX_BYTES) {
      sendJson(response, 413, { error: 'Pricing source is larger than 8 MB.' });
      return;
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (buffer.byteLength > MAX_BYTES) {
      sendJson(response, 413, { error: 'Pricing source is larger than 8 MB.' });
      return;
    }

    response.writeHead(upstream.status, {
      ...corsHeaders(),
      'content-type':
        upstream.headers.get('content-type') ?? 'application/octet-stream',
      'x-pricing-proxy': 'local',
    });
    response.end(buffer);
  } catch (error) {
    const message =
      error instanceof Error && error.name === 'TimeoutError'
        ? 'The pricing source timed out.'
        : `Could not fetch the pricing source (${error instanceof Error ? error.message : 'unknown error'}).`;
    sendJson(response, 502, { error: message });
  }
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${PORT}`);

  if (request.method === 'OPTIONS') {
    response.writeHead(204, corsHeaders());
    response.end();
    return;
  }
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }
  if (url.pathname === '/health') {
    sendJson(response, 200, { ok: true });
    return;
  }
  if (url.pathname !== '/fetch') {
    sendJson(response, 404, { error: 'Not found.' });
    return;
  }

  const target = url.searchParams.get('url');
  if (!target) {
    sendJson(response, 400, { error: 'Missing url parameter.' });
    return;
  }
  void fetchPricing(target, response);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`pricing proxy listening on http://127.0.0.1:${PORT}`);
});

function shutdown() {
  server.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

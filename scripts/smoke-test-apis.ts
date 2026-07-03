/**
 * Quick smoke test for public website APIs.
 * Run while the API server is up: npm run dev (in another terminal)
 *
 * Usage: npm run test:api
 *        API_BASE=http://127.0.0.1:5001 npm run test:api
 */

const BASE = process.env.API_BASE || 'http://127.0.0.1:5001';

const ENDPOINTS = [
  { method: 'GET', path: '/', label: 'Health' },
  { method: 'GET', path: '/api/website/dynamic-section?productsLimit=5', label: 'Home' },
  { method: 'GET', path: '/api/website/search/init', label: 'Search init' },
  { method: 'GET', path: '/api/website/search?limit=2', label: 'Search' },
  { method: 'GET', path: '/api/website/admin-banners', label: 'Admin banners' },
  { method: 'GET', path: '/api/website/categories', label: 'Categories' },
  { method: 'GET', path: '/api/website/blogs?limit=3', label: 'Blogs' },
  { method: 'GET', path: '/api/website/subscription-plans', label: 'Subscription plans' },
  { method: 'GET', path: '/api/website/footer', label: 'Footer' },
];

type Row = {
  label: string;
  path: string;
  status: number | 'ERR';
  ok: boolean;
  detail: string;
};

function hintFor403(body: string): string {
  if (body.includes('API is running')) return body.slice(0, 80);
  return (
    '403 — likely wrong service on this port (macOS AirPlay uses 5000). ' +
    'Start backend with PORT=5001 and retry.'
  );
}

async function probe(
  method: string,
  path: string,
  label: string,
): Promise<Row> {
  const url = `${BASE}${path}`;
  try {
    const res = await fetch(url, {
      method,
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    let detail = text.slice(0, 120).replace(/\s+/g, ' ');

    if (res.status === 403 && label === 'Health') {
      detail = hintFor403(text);
    } else {
      try {
        const json = JSON.parse(text) as Record<string, unknown>;
        if (json.success !== undefined) detail = `success=${json.success}`;
        if (typeof json.message === 'string') detail += ` | ${json.message}`;
        if (typeof json.error === 'string') detail += ` | ${json.error}`;
        if (Array.isArray(json.data)) detail += ` | count=${json.data.length}`;
        if (Array.isArray(json.sections)) detail += ` | sections=${json.sections.length}`;
      } catch {
        if (text.includes('API is running')) detail = 'API is running...';
      }
    }

    return {
      label,
      path,
      status: res.status,
      ok: res.ok,
      detail,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const hint =
      /ECONNREFUSED|fetch failed/i.test(message)
        ? ' — is `npm run dev` running?'
        : '';
    return { label, path, status: 'ERR', ok: false, detail: message + hint };
  }
}

async function main() {
  console.log(`Smoke testing ${BASE}`);
  console.log('(Keep `npm run dev` running in another terminal)\n');

  const rows: Row[] = [];
  for (const ep of ENDPOINTS) {
    rows.push(await probe(ep.method, ep.path, ep.label));
  }

  const pad = (s: string, n: number) => s.padEnd(n);
  console.log(`${pad('STATUS', 8)} ${pad('HTTP', 6)} ${pad('API', 22)} DETAIL`);
  console.log('-'.repeat(90));
  for (const r of rows) {
    const status = r.ok ? 'PASS' : 'FAIL';
    console.log(`${pad(status, 8)} ${pad(String(r.status), 6)} ${pad(r.label, 22)} ${r.detail}`);
  }

  const failed = rows.filter((r) => !r.ok).length;
  console.log(`\n${rows.length - failed}/${rows.length} passed`);
  process.exit(failed > 0 ? 1 : 0);
}

void main();

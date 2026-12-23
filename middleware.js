// azr-who · proxy Vercel  ©azrDev
//
// Semua permintaan ke domain Vercel diteruskan ke server azr-who yang berjalan di Termux
// lewat tunnel Cloudflare. Setiap permintaan DITANDATANGANI (HMAC) supaya server hanya
// menerima lewat proxy ini, dan IP asli pengunjung ikut dikirim agar blokir IP bekerja.
//
// File ini TIDAK berisi rahasia. Rahasianya diisi di Vercel (Settings → Environment Variables):
//   AZR_SECRET dan AZR_TOPIC  (nilainya ditampilkan oleh server azr-who di Termux)
// Selama belum diisi, situs menampilkan pesan 'belum disetel' dan menolak semua permintaan.

const SECRET = process.env.AZR_SECRET || 'cff657b4793f5e90901110d1a4d08c5c708c5ea6c15ed7a1d211ecc63440d26a';
const TOPIC = process.env.AZR_TOPIC || 'azrwho-0423af029933ebbbf9a964cbe2834823';

const NTFY = 'https://ntfy.sh';
const MAX_BODY = 2048;
// satu-satunya pengecualian: unggahan gambar tokoh (JPEG yang sudah dikecilkan peramban, maks 256 KB)
const PHOTO_PATH = '/x/photo';
const MAX_PHOTO_BODY = 256 * 1024;
const FIND_TTL = 60_000;
const ORIGIN_TIMEOUT = 45_000;

const FORWARD_REQUEST = ['content-type', 'accept', 'user-agent', 'origin', 'x-azr', 'x-azr-token', 'if-none-match'];
const KEEP_RESPONSE = [
  'content-type', 'cache-control', 'etag', 'vary', 'retry-after', 'allow',
  'content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy',
  'permissions-policy', 'cross-origin-opener-policy', 'cross-origin-resource-policy', 'x-azr-app',
];

const enc = new TextEncoder();
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (text) => Uint8Array.from(text.match(/../g) || [], (h) => parseInt(h, 16));

let keyPromise;
const hmacKey = () => (keyPromise ??= crypto.subtle.importKey('raw', unhex(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']));
const sign = async (message) => hex(await crypto.subtle.sign('HMAC', await hmacKey(), enc.encode(message)));
const sha256 = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

/** cek tanda tangan pengumuman dengan perbandingan waktu-konstan bawaan WebCrypto */
async function verifyAnnouncement(url, time, signature) {
  if (!/^[0-9a-f]{64}$/.test(signature)) return false;
  return crypto.subtle.verify('HMAC', await hmacKey(), unhex(signature), enc.encode(`${url}|${time}`));
}

/* ── mencari alamat tunnel terbaru lewat ntfy ── */
let found = { url: '', at: 0 };
let pending = null;

async function discover() {
  let text;
  try {
    const response = await fetch(`${NTFY}/${TOPIC}/json?poll=1&since=all`, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/x-ndjson' } });
    if (!response.ok) return null;
    text = await response.text();
  } catch {
    return null;
  }
  let best = null;
  for (const line of text.split('\n')) {
    let message;
    try {
      const outer = JSON.parse(line);
      if (outer.event !== 'message') continue;
      message = JSON.parse(outer.message);
    } catch {
      continue;
    }
    const { u, t, s } = message || {};
    if (typeof u !== 'string' || !Number.isSafeInteger(t) || typeof s !== 'string') continue;
    if (u !== '' && !/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(u)) continue;
    if (Date.now() - t > 26 * 3600_000 || t > Date.now() + 300_000) continue;
    if (!(await verifyAnnouncement(u, t, s))) continue;
    if (!best || t > best.t) best = { u, t };
  }
  return best ? best.u : '';
}

async function findOrigin(force = false) {
  const now = Date.now();
  if (!force && found.at && now - found.at < (found.url ? FIND_TTL : 5000)) return found.url;
  pending ??= discover().finally(() => { pending = null; });
  const url = await pending;
  if (url === null) return found.url; // ntfy tidak terjangkau: pakai alamat terakhir yang diketahui
  found = { url, at: Date.now() };
  return url;
}

/* ── jawaban cadangan ── */
const OFFLINE_PAGE = `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>azr-who · offline</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(900px 500px at 20% 10%,#3b1d6e,transparent 60%),radial-gradient(700px 500px at 90% 90%,#0b4f6c,transparent 60%),#0d0a1a;color:#f4efff;font:16px/1.5 system-ui,sans-serif}main{max-width:420px;text-align:center;border:3px solid #f4efff;border-radius:18px;padding:28px 24px;background:#171227;box-shadow:8px 8px 0 #36c5ff}h1{margin:0 0 8px;font-size:28px;text-transform:uppercase;letter-spacing:.04em}p{margin:0 0 6px;opacity:.85}small{opacity:.55}</style><main><h1>Server offline</h1><p>azr-who sedang tidak menyala. Coba lagi beberapa saat lagi.</p><small>©azrDev</small></main></html>`;

const SAFE_PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function reply(status, body, type, extra = {}) {
  return new Response(body, {
    status,
    headers: {
      'content-type': type,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      ...extra,
    },
  });
}

function offline(request, wantsHtml) {
  if (new URL(request.url).pathname.startsWith('/x/')) {
    return reply(503, JSON.stringify({ error: 'Server azr-who sedang offline.', offline: true }), 'application/json; charset=utf-8', { 'retry-after': '10' });
  }
  if (wantsHtml) return reply(503, OFFLINE_PAGE, 'text/html; charset=utf-8', { 'content-security-policy': SAFE_PAGE_CSP, 'retry-after': '10' });
  return reply(503, 'offline', 'text/plain; charset=utf-8', { 'retry-after': '10' });
}

async function readLimited(request, limit) {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** kirim satu permintaan ke server; {response} bila server azr-who menjawab, {failed} bila tidak */
async function forward(origin, request, parts) {
  const { path, method, body, ip, host } = parts;
  const ts = String(Date.now());
  const nonce = randomHex(16);
  const signature = await sign([ts, nonce, method, path, ip, host, await sha256(body)].join('\n'));
  const headers = new Headers();
  for (const name of FORWARD_REQUEST) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set('x-azr-ts', ts);
  headers.set('x-azr-nonce', nonce);
  headers.set('x-azr-ip', ip);
  headers.set('x-azr-host', host);
  headers.set('x-azr-sig', signature);
  let upstream;
  try {
    upstream = await fetch(origin + path, {
      method,
      headers,
      body: method === 'POST' ? body : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(ORIGIN_TIMEOUT),
    });
  } catch (error) {
    return { failed: error?.name === 'TimeoutError' ? 'timeout' : 'network' };
  }
  // jawaban asli dari azr-who selalu membawa x-azr-app; selain itu = halaman galat Cloudflare dsb.
  if (upstream.headers.get('x-azr-app') !== '1') {
    await upstream.body?.cancel().catch(() => {});
    return { failed: 'tunnel' };
  }
  const out = new Headers();
  for (const name of KEEP_RESPONSE) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  return { response: new Response(upstream.body, { status: upstream.status, headers: out }) };
}

const CONFIGURED = /^[0-9a-f]{64}$/.test(SECRET) && /^azrwho-[0-9a-f]{32}$/.test(TOPIC);

export default async function middleware(request) {
  if (!CONFIGURED) {
    return reply(503, 'azr-who belum disetel: isi Environment Variables AZR_SECRET dan AZR_TOPIC di Vercel (nilainya ada di panel Termux, Pengaturan), lalu deploy ulang.', 'text/plain; charset=utf-8');
  }
  const method = request.method;
  if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') {
    return reply(405, 'method not allowed', 'text/plain; charset=utf-8', { allow: 'GET, HEAD, POST' });
  }
  const url = new URL(request.url);
  const path = url.pathname + url.search;
  if (path.length > 400) return reply(414, 'uri too long', 'text/plain; charset=utf-8');

  let body = new Uint8Array(0);
  if (method === 'POST') {
    body = await readLimited(request, path === PHOTO_PATH ? MAX_PHOTO_BODY : MAX_BODY);
    if (!body) return reply(413, JSON.stringify({ error: 'Permintaan terlalu besar.' }), 'application/json; charset=utf-8');
  }

  // Vercel menimpa header ini dengan IP asli klien; nilai buatan pengunjung tidak dipercaya
  const ip = (request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0] || '').trim();
  const host = (request.headers.get('host') || url.host).toLowerCase();
  if (!ip) return reply(400, JSON.stringify({ error: 'Alamat IP tidak terbaca.' }), 'application/json; charset=utf-8');

  const wantsHtml = (request.headers.get('accept') || '').includes('text/html');
  const parts = { path, method, body, ip, host };

  let origin = await findOrigin(false);
  if (!origin) return offline(request, wantsHtml);

  let result = await forward(origin, request, parts);
  if (result.failed === 'tunnel' || result.failed === 'network') {
    // tunnel mungkin berganti alamat; cari lagi sekali. (Waktu habis tidak diulang agar tidak menumpuk.)
    const fresh = await findOrigin(true);
    if (fresh && fresh !== origin) {
      origin = fresh;
      result = await forward(origin, request, parts);
    } else if (method !== 'POST') {
      // permintaan baca boleh dicoba sekali lagi (mis. koneksi lama baru saja diputus); POST tidak, agar tak terkirim ganda
      await new Promise((resolve) => setTimeout(resolve, 350));
      result = await forward(origin, request, parts);
    }
  }
  if (result.response) return result.response;
  if (result.failed === 'timeout') {
    return reply(504, JSON.stringify({ error: 'Server terlalu lama menjawab. Coba lagi.' }), 'application/json; charset=utf-8');
  }
  if (result.failed === 'tunnel') found = { url: '', at: Date.now() }; // alamat basi: cari lagi setelah beberapa detik
  return offline(request, wantsHtml);
}

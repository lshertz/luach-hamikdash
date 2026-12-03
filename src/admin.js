// Admin panel for לוח המקדש: dedications (stored in D1) and corrections to the service text (committed to GitHub).
// Everything under /admin (the page and its API at /admin/api) requires a valid Cloudflare Access token for an allowed email.
import ADMIN_PAGE from './admin.html';

const LANGS = ['he', 'en', 'fr', 'es', 'yi'];
const TEXT_FIELDS = ['title', 'summary', 'detail', 'place', 'who'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const noStore = { 'Cache-Control': 'no-store' };
const out = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...noStore } });
const fail = (status, error) => out({ error }, status);

/* ---------- Sign-in (Cloudflare Access) ---------- */

const b64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
let certCache = { at: 0, keys: [] };

async function accessKeys(team) {
  if (Date.now() - certCache.at < 3600e3 && certCache.keys.length) return certCache.keys;
  const r = await fetch(`${team}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error('certs');
  certCache = { at: Date.now(), keys: (await r.json()).keys || [] };
  return certCache.keys;
}

// Returns the signed-in email, or null. Checks signature, audience, issuer, expiry and the ADMIN_EMAILS list.
async function signedIn(request, env) {
  const host = new URL(request.url).hostname;
  // Local development only (wrangler dev): DEV_ADMIN_EMAIL comes from .dev.vars, which is never deployed.
  if (env.DEV_ADMIN_EMAIL && (host === 'localhost' || host === '127.0.0.1')) return env.DEV_ADMIN_EMAIL;
  const team = (env.ACCESS_TEAM_DOMAIN || '').replace(/\/$/, ''), aud = env.ACCESS_AUD;
  if (!team || !aud) return null;
  const jwt = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!jwt) return null;
  const [h, p, s] = jwt.split('.');
  if (!h || !p || !s) return null;
  try {
    const head = JSON.parse(new TextDecoder().decode(b64url(h)));
    const claims = JSON.parse(new TextDecoder().decode(b64url(p)));
    if (head.alg !== 'RS256') return null;
    const jwk = (await accessKeys(team)).find(k => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
    if (!ok) return null;
    const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!auds.includes(aud) || claims.iss !== team || !(claims.exp * 1000 > Date.now())) return null;
    const email = String(claims.email || '').toLowerCase();
    const allowed = (env.ADMIN_EMAILS || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
    if (!email || (allowed.length && !allowed.includes(email))) return null;
    return email;
  } catch (e) {
    return null;
  }
}

/* ---------- Dedications (D1) ---------- */

const pub = r => ({ kind: r.kind, name: r.name, nameLatin: r.name_latin || null, byLine: r.by_line || null, start: r.start_date, end: r.end_date });
const full = r => ({ id: r.id, start: r.start_date, end: r.end_date, kind: r.kind, name: r.name, nameLatin: r.name_latin || '', byLine: r.by_line || '', privateNote: r.private_note || '', active: !!r.active, updated: r.updated_at });

async function getSetting(env, key, fallback) {
  const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  return r ? JSON.parse(r.value) : fallback;
}
const INVITE_DEFAULT = { on: false };

// Public: GET /api/v1/dedications?date=YYYY-MM-DD. Never returns private notes.
export async function publicDedications(url, env) {
  const date = url.searchParams.get('date') || '';
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60', 'Access-Control-Allow-Origin': '*' };
  if (!DATE.test(date)) return new Response(JSON.stringify({ error: 'date must be YYYY-MM-DD' }), { status: 400, headers });
  if (!env.DB) return new Response(JSON.stringify({ date, dedications: [] }), { headers });
  try {
    const { results } = await env.DB.prepare('SELECT * FROM dedications WHERE active = 1 AND start_date <= ?1 AND end_date >= ?1 ORDER BY start_date, id').bind(date).all();
    const body = { date, dedications: results.map(pub) };
    const invite = await getSetting(env, 'invite', INVITE_DEFAULT);
    if (!results.length && invite.on) body.invite = { form: true, email: env.DEDICATIONS_EMAIL || '' };
    return new Response(JSON.stringify(body), { headers });
  } catch (e) {
    return new Response(JSON.stringify({ date, dedications: [] }), { headers });
  }
}

function cleanDedication(b) {
  const s = v => (typeof v === 'string' ? v.trim() : '');
  const d = { start: s(b.start), end: s(b.end) || s(b.start), kind: b.kind === 'honor' ? 'honor' : 'memory', name: s(b.name), nameLatin: s(b.nameLatin), byLine: s(b.byLine), privateNote: s(b.privateNote), active: b.active === false ? 0 : 1 };
  if (!DATE.test(d.start) || !DATE.test(d.end)) return { error: 'Start and end dates are required.' };
  if (d.end < d.start) return { error: 'The end date is before the start date.' };
  if (!d.name) return { error: 'The name is required.' };
  if (d.name.length > 200 || d.nameLatin.length > 200 || d.byLine.length > 200 || d.privateNote.length > 2000) return { error: 'A field is too long.' };
  return { d };
}

async function dedicationsApi(request, env, rest) {
  if (!env.DB) return fail(503, 'The dedications database is not connected yet (D1 binding "DB").');
  const m = /^\/(\d+)$/.exec(rest);
  if (rest === '' && request.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT * FROM dedications ORDER BY start_date DESC, id DESC').all();
    return out({ dedications: results.map(full) });
  }
  if (rest === '' && request.method === 'POST') {
    const { d, error } = cleanDedication(await request.json());
    if (error) return fail(400, error);
    const r = await env.DB.prepare('INSERT INTO dedications (start_date, end_date, kind, name, name_latin, by_line, private_note, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *')
      .bind(d.start, d.end, d.kind, d.name, d.nameLatin || null, d.byLine || null, d.privateNote || null, d.active).first();
    return out({ dedication: full(r) }, 201);
  }
  if (m && request.method === 'PUT') {
    const { d, error } = cleanDedication(await request.json());
    if (error) return fail(400, error);
    const r = await env.DB.prepare("UPDATE dedications SET start_date = ?, end_date = ?, kind = ?, name = ?, name_latin = ?, by_line = ?, private_note = ?, active = ?, updated_at = datetime('now') WHERE id = ? RETURNING *")
      .bind(d.start, d.end, d.kind, d.name, d.nameLatin || null, d.byLine || null, d.privateNote || null, d.active, +m[1]).first();
    return r ? out({ dedication: full(r) }) : fail(404, 'No such dedication.');
  }
  if (m && request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM dedications WHERE id = ?').bind(+m[1]).run();
    return out({ deleted: +m[1] });
  }
  return fail(405, 'Method not allowed.');
}

async function settingsApi(request, env) {
  if (!env.DB) return fail(503, 'The dedications database is not connected yet (D1 binding "DB").');
  const info = () => ({ email: env.DEDICATIONS_EMAIL || '', notify: !!(env.EMAIL && env.NOTIFY_TO) });
  if (request.method === 'GET') {
    const invite = await getSetting(env, 'invite', INVITE_DEFAULT);
    return out({ invite: { on: !!invite.on }, ...info() });
  }
  if (request.method === 'PUT') {
    const b = await request.json();
    const invite = { on: !!b.invite?.on };
    await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind('invite', JSON.stringify(invite)).run();
    return out({ invite, ...info() });
  }
  return fail(405, 'Method not allowed.');
}

/* ---------- Dedication requests from visitors ---------- */

const DEDICATION_FEE = 18; // shekels per day, as shown on the site's form (public/index.html)
const EMAIL_RE = /^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[^\s@<>"(),;:]+$/;
const oneLine = (v, max) => (typeof v === 'string' ? v.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim() : '').slice(0, max);
const isoDay = d => d.toISOString().slice(0, 10);

async function ipHash(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const data = new TextEncoder().encode(ip + '|' + (env.ACCESS_AUD || 'luach'));
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

// Public: POST /api/v1/dedication-requests, from the form on the site. Saved for the admin panel, and emailed to NOTIFY_TO if set.
export async function dedicationRequest(request, env, ctx) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', ...noStore };
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (request.method !== 'POST') return reply({ error: 'method' }, 405);
  if (!env.DB) return reply({ error: 'closed' }, 503);
  if (+(request.headers.get('Content-Length') || 0) > 20000) return reply({ error: 'invalid' }, 413);
  let b;
  try { b = await request.json(); } catch (e) { return reply({ error: 'invalid' }, 400); }
  const invite = await getSetting(env, 'invite', INVITE_DEFAULT);
  if (!invite.on) return reply({ error: 'closed' }, 403);
  // Automated senders fill the hidden field or send within a second or two of the form opening; accept quietly and keep nothing.
  if (b.website || !(+b.elapsed >= 2500)) return reply({ ok: true });
  const r = {
    start: oneLine(b.start, 10), end: oneLine(b.end, 10) || oneLine(b.start, 10),
    kind: b.kind === 'honor' ? 'honor' : 'memory',
    name: oneLine(b.name, 200), byLine: oneLine(b.byLine, 200),
    requester: oneLine(b.requester, 120), email: oneLine(b.email, 200).toLowerCase(), phone: oneLine(b.phone, 40),
    message: (typeof b.message === 'string' ? b.message.replace(/\r/g, '').trim() : '').slice(0, 2000),
    lang: ['he', 'en', 'fr', 'es', 'yi'].includes(b.lang) ? b.lang : 'he',
  };
  if (!r.name || !r.requester || !EMAIL_RE.test(r.email) || !DATE.test(r.start) || !DATE.test(r.end)) return reply({ error: 'required' }, 400);
  if (r.end < r.start) return reply({ error: 'dates' }, 400);
  const yesterday = isoDay(new Date(Date.now() - 864e5)), limit = isoDay(new Date(Date.now() + 3 * 366 * 864e5));
  if (r.start < yesterday || r.end > limit || (Date.parse(r.end) - Date.parse(r.start)) / 864e5 > 366) return reply({ error: 'dates' }, 400);
  const ip = await ipHash(request, env);
  const recent = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM dedication_requests WHERE ip_hash = ?1 AND created_at > datetime('now', '-1 hour')) AS mine, (SELECT COUNT(*) FROM dedication_requests WHERE created_at > datetime('now', '-1 day')) AS everyone").bind(ip).first();
  if (recent.mine >= 3 || recent.everyone >= 100) return reply({ error: 'tooMany' }, 429);
  const row = await env.DB.prepare('INSERT INTO dedication_requests (start_date, end_date, kind, name, by_line, requester_name, email, phone, message, lang, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id, created_at')
    .bind(r.start, r.end, r.kind, r.name, r.byLine || null, r.requester, r.email, r.phone || null, r.message || null, r.lang, ip).first();
  const mail = notifyRequest(env, { ...r, id: row.id }, new URL(request.url).origin).catch(e => console.log('notify failed', e && (e.code || e.message)));
  if (ctx && ctx.waitUntil) ctx.waitUntil(mail); else await mail;
  return reply({ ok: true });
}

async function notifyRequest(env, r, origin) {
  if (!env.EMAIL || !env.NOTIFY_TO || !env.DEDICATIONS_EMAIL) return;
  const dates = r.start === r.end ? r.start : `${r.start} to ${r.end}`;
  const days = Math.round((Date.parse(r.end) - Date.parse(r.start)) / 864e5) + 1;
  const lines = [
    'A new dedication request arrived from the site.',
    '',
    `${r.kind === 'honor' ? 'In honor of' : 'In memory of'}: ${r.name}`,
    `Dates: ${dates}`,
    `Fee: ${days} day${days > 1 ? 's' : ''} × ₪${DEDICATION_FEE} = ₪${days * DEDICATION_FEE}`,
    r.byLine ? `Dedicated by: ${r.byLine}` : null,
    '',
    `From: ${r.requester} <${r.email}>`,
    r.phone ? `Phone: ${r.phone}` : null,
    `Site language: ${r.lang}`,
    ...(r.message ? ['', 'Message:', r.message] : []),
    '',
    `Reply to this email to answer ${r.requester} directly.`,
    `All requests: ${origin}/admin (Requests tab)`,
  ];
  const text = lines.filter(x => typeof x === 'string').join('\n');
  await env.EMAIL.send({
    to: env.NOTIFY_TO,
    from: { email: env.DEDICATIONS_EMAIL, name: 'Luach HaMikdash' },
    replyTo: { email: r.email, name: r.requester },
    subject: `Dedication request: ${r.name} (${dates})`,
    text,
  });
}

const reqOut = r => ({ id: r.id, start: r.start_date, end: r.end_date, kind: r.kind, name: r.name, byLine: r.by_line || '', requester: r.requester_name, email: r.email, phone: r.phone || '', message: r.message || '', lang: r.lang || '', status: r.status, created: r.created_at });

async function requestsApi(request, env, rest) {
  if (!env.DB) return fail(503, 'The dedications database is not connected yet (D1 binding "DB").');
  const m = /^\/(\d+)$/.exec(rest);
  if (rest === '' && request.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT * FROM dedication_requests ORDER BY id DESC LIMIT 500').all();
    return out({ requests: results.map(reqOut) });
  }
  if (m && request.method === 'PUT') {
    const b = await request.json();
    if (!['new', 'done', 'declined'].includes(b.status)) return fail(400, 'Unknown status.');
    const r = await env.DB.prepare('UPDATE dedication_requests SET status = ? WHERE id = ? RETURNING *').bind(b.status, +m[1]).first();
    return r ? out({ request: reqOut(r) }) : fail(404, 'No such request.');
  }
  if (m && request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM dedication_requests WHERE id = ?').bind(+m[1]).run();
    return out({ deleted: +m[1] });
  }
  return fail(405, 'Method not allowed.');
}

/* ---------- Service text (GitHub) ---------- */

const PAGE_PATH = 'public/index.html';
const DATA_RE = /(<script type="application\/json" id="data">)([\s\S]*?)(<\/script>)/;

function gh(env, path, init = {}) {
  return fetch(`${env.GITHUB_API || 'https://api.github.com'}/repos/${env.GITHUB_REPO || 'lshertz/luach-hamikdash'}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'luach-hamikdash-admin', ...(init.headers || {}) },
  });
}
const branch = env => env.GITHUB_BRANCH || 'main';
function fromB64(s) { return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), c => c.charCodeAt(0))); }
function toB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function readPage(env) {
  const r = await gh(env, `/contents/${PAGE_PATH}?ref=${branch(env)}`);
  if (r.status === 401) throw new Error('GitHub refused the key (GITHUB_TOKEN). It may have expired: make a new one and replace the secret.');
  if (!r.ok) throw new Error(`GitHub read failed (${r.status})`);
  const j = await r.json();
  const html = j.content ? fromB64(j.content) : await (await gh(env, `/git/blobs/${j.sha}`, { headers: { Accept: 'application/vnd.github.raw+json' } })).text();
  const m = DATA_RE.exec(html);
  if (!m) throw new Error('Data block not found in the page.');
  return { html, sha: j.sha, data: JSON.parse(m[2]) };
}
// The data block is written exactly as it is stored: one-space indentation between newlines.
const writeData = (html, data) => html.replace(DATA_RE, (_, a, __, c) => `${a}\n${JSON.stringify(data, null, 1)}\n${c}`);

const httpsUrl = u => typeof u === 'string' && /^https:\/\/\S+$/.test(u.trim());
function cleanList(list, fields, label) {
  if (!Array.isArray(list)) return { error: `${label} must be a list.` };
  const res = [];
  for (const x of list) {
    const o = {};
    for (const f of fields) if (x[f] !== undefined && x[f] !== '') o[f] = typeof x[f] === 'string' ? x[f].trim() : x[f];
    if (o.url !== undefined && !httpsUrl(o.url)) return { error: `${label}: every link must start with https://` };
    res.push(o);
  }
  return { list: res };
}

// Applies an edit from the panel to one activity. Only these fields can change; everything else is kept.
function applyEdit(a, e) {
  for (const f of TEXT_FIELDS) if (typeof e.he?.[f] === 'string') {
    const v = e.he[f].trim();
    if (f === 'title' && !v) return 'The Hebrew title cannot be empty.';
    if (v) a[f] = v; else delete a[f];
  }
  for (const l of LANGS.slice(1)) {
    if (!e[l]) continue;
    const cur = { ...((a.i18n || {})[l] || {}) };
    for (const f of TEXT_FIELDS) if (typeof e[l][f] === 'string') { const v = e[l][f].trim(); if (v) cur[f] = v; else delete cur[f]; }
    a.i18n = a.i18n || {};
    if (Object.keys(cur).length) a.i18n[l] = cur; else delete a.i18n[l];
  }
  if (e.textStatus === 'draft' || e.textStatus === 'reviewed') a.textStatus = e.textStatus;
  if (e.sources) {
    // Shared sources ({shared, quote}) are kept as they are; the panel edits only direct sources.
    const r = cleanList(e.sources, ['shared', 'ref', 'url', 'quote', 'verified'], 'Sources');
    if (r.error) return r.error;
    for (const s of r.list) { if (!s.shared && !s.ref) return 'Every source needs a reference.'; if (s.verified !== undefined) s.verified = s.verified === true; }
    a.sources = r.list;
  }
  if (e.learnMore) { const r = cleanList(e.learnMore, ['title', 'url', 'by'], 'Explanations'); if (r.error) return r.error; a.learnMore = r.list; }
  if (e.media) { const r = cleanList(e.media, ['kind', 'title', 'url', 'by'], 'Videos'); if (r.error) return r.error; a.media = r.list.map(x => ({ kind: 'video', ...x })); }
  return null;
}

async function contentApi(request, env, rest) {
  if (!env.GITHUB_TOKEN) return fail(503, 'The GitHub key (secret GITHUB_TOKEN) is not set yet, so text cannot be edited.');
  if (rest === '' && request.method === 'GET') {
    const { sha, data } = await readPage(env);
    return out({ sha, phases: data.phases, sharedSources: data.sharedSources, activities: data.activities, repo: env.GITHUB_REPO || 'lshertz/luach-hamikdash', branch: branch(env) });
  }
  const m = /^\/activities\/([a-z0-9-]+)$/.exec(rest);
  if (m && request.method === 'PUT') {
    const b = await request.json();
    const reason = String(b.reason || '').trim(), authority = String(b.authority || '').trim();
    if (!reason) return fail(400, 'Please describe the change.');
    if (!authority) return fail(400, 'Please give the halachic source or authority for the change.');
    for (let attempt = 0; attempt < 2; attempt++) {
      const page = await readPage(env);
      const a = page.data.activities.find(x => x.id === m[1]);
      if (!a) return fail(404, 'No such activity.');
      if (attempt === 0 && b.baseSha && b.baseSha !== page.sha) {
        // Someone else changed the page since the panel loaded it: compare this activity only.
        const before = JSON.stringify(b.base || null);
        if (b.base && before !== JSON.stringify(a)) return fail(409, 'This step was changed since you opened it. Reload it and make your change again.');
      }
      const before = JSON.stringify(a);
      const error = applyEdit(a, b.edit || {});
      if (error) return fail(400, error);
      if (JSON.stringify(a) === before) return out({ unchanged: true });
      const html = writeData(page.html, page.data);
      const title = `${a.id}: ${reason}`.replace(/\s+/g, ' ').slice(0, 72);
      const message = `${title}\n\nSource: ${authority}\n\nEdited in the admin panel.`;
      const author = { name: env.COMMIT_NAME || 'lshertz', email: env.COMMIT_EMAIL || '1276948+lshertz@users.noreply.github.com' };
      const r = await gh(env, `/contents/${PAGE_PATH}`, { method: 'PUT', body: JSON.stringify({ message, content: toB64(html), sha: page.sha, branch: branch(env), author, committer: author }) });
      if (r.status === 409 || r.status === 422) continue; // the file moved on between read and write: try once more on the new version
      if (!r.ok) return fail(502, `GitHub refused the change (${r.status}).`);
      const j = await r.json();
      return out({ commit: j.commit?.html_url, sha: j.content?.sha, activity: a });
    }
    return fail(409, 'The page changed while saving. Please try again.');
  }
  return fail(405, 'Method not allowed.');
}

/* ---------- Routing ---------- */

export async function admin(request, env) {
  const url = new URL(request.url);
  const email = await signedIn(request, env);
  if (!email) return new Response('Sign-in required.', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...noStore } });
  if (url.pathname === '/admin' || url.pathname === '/admin/') {
    return new Response(ADMIN_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', ...noStore } });
  }
  // Writes must come from the panel itself.
  if (request.method !== 'GET' && request.headers.get('X-Admin') !== '1') return fail(403, 'Forbidden.');
  const p = url.pathname.slice('/admin/api'.length);
  try {
    if (p === '/me') return out({ email, db: !!env.DB, github: !!env.GITHUB_TOKEN });
    if (p === '/dedications' || p.startsWith('/dedications/')) return await dedicationsApi(request, env, p.slice('/dedications'.length));
    if (p === '/settings') return await settingsApi(request, env);
    if (p === '/requests' || p.startsWith('/requests/')) return await requestsApi(request, env, p.slice('/requests'.length));
    if (p === '/content' || p.startsWith('/content/')) return await contentApi(request, env, p.slice('/content'.length));
    return fail(404, 'Not found.');
  } catch (e) {
    return fail(500, String(e.message || e));
  }
}

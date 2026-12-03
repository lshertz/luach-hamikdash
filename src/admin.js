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
const INVITE_DEFAULT = { on: false, url: '' };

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
    if (!results.length && invite.on && invite.url) body.invite = { url: invite.url };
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
  if (request.method === 'GET') return out({ invite: await getSetting(env, 'invite', INVITE_DEFAULT) });
  if (request.method === 'PUT') {
    const b = await request.json();
    const url = String(b.invite?.url || '').trim();
    if (url && !/^(https:\/\/|mailto:)/i.test(url)) return fail(400, 'The link must start with https:// or mailto:');
    const on = !!b.invite?.on;
    if (on && !/^(https:\/\/[^\s\/]+\.[^\s]+|mailto:[^\s@]+@[^\s@]+\.[^\s]+)$/i.test(url)) return fail(400, 'To show the invitation, add a link for its button: an email such as mailto:you@example.org, or a web page starting with https://');
    const invite = { on, url };
    await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind('invite', JSON.stringify(invite)).run();
    return out({ invite });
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
    if (p === '/content' || p.startsWith('/content/')) return await contentApi(request, env, p.slice('/content'.length));
    return fail(404, 'Not found.');
  } catch (e) {
    return fail(500, String(e.message || e));
  }
}

// Public API for לוח המקדש. Static pages are served from public/; this Worker answers /api/* and /day/*.
// All data and day logic come from public/index.html through src/generated/core.js (scripts/build-core.mjs).
import C from './generated/core.js';
import { admin, publicDedications, dedicationRequest } from './admin.js';

const SITE = 'https://luachhamikdash.org';
const VERSION = 'v1';
const LANGS = ['he', 'en', 'fr', 'es', 'yi'];
const MAX_RANGE = 62;
const PHASE_IDX = C.PH;

const hm = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Jerusalem' });
const jDate = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Jerusalem' });

const utc = (y, m, d) => new Date(Date.UTC(y, m, d, 12));
const iso = d => d.toISOString().slice(0, 10);
const pageUrl = (d, id) => `${SITE}/#d-${iso(d).replace(/-/g, '')}${id ? '/' + id : ''}`;
// Restriction notes not yet checked against a source are never published.
const restrictions = (a, lang) => (a.restrictions || []).filter(r => !r.unverified).map(r => (r.i18n && r.i18n[lang]) || r.he);

function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return null;
  const d = utc(+m[1], +m[2] - 1, +m[3]);
  return iso(d) === s ? d : null;
}
const todayJerusalem = () => parseDate(jDate.format(new Date()));

// Hebrew date to secular date: /api/v1/hebrew/5787/kislev/25. Month names in Latin letters, e.g. kislev, adar-1.
const HMONTH = { tishrei: 'Tishri', tishri: 'Tishri', cheshvan: 'Heshvan', heshvan: 'Heshvan', marcheshvan: 'Heshvan', kislev: 'Kislev', tevet: 'Tevet', shevat: 'Shevat',
  adar: 'Adar', 'adar-1': 'Adar I', 'adar-i': 'Adar I', 'adar-2': 'Adar II', 'adar-ii': 'Adar II', nisan: 'Nisan', iyar: 'Iyar', sivan: 'Sivan', tamuz: 'Tamuz', tammuz: 'Tamuz', av: 'Av', elul: 'Elul' };
function fromHebrew(hy, slug, hd) {
  const want = HMONTH[slug]; if (!want || hd < 1 || hd > 30) return null;
  // Tishrei of year hy falls in September or October of secular year hy - 3761.
  let d = utc(hy - 3761, 8, 1);
  for (let i = 0; i < 400; i++, d = utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)) {
    const h = C.heb(d);
    if (h.year === hy && h.monthEn === want && h.day === hd) return d;
    // A plain Adar request in a leap year means Adar II (the month of Purim).
    if (want === 'Adar' && h.year === hy && h.monthEn === 'Adar II' && h.day === hd) return d;
    if (h.year > hy) break;
  }
  return null;
}

function options(url) {
  const q = url.searchParams;
  const lang = LANGS.includes(q.get('lang')) ? q.get('lang') : 'he';
  const method = C.METHODS[q.get('method')] ? q.get('method') : 'gra';
  const alot = C.ALOTS[q.get('alot')] ? q.get('alot') : 'm72';
  return { lang, method, alot };
}

const time = x => x == null ? null : { utc: new Date(x).toISOString(), jerusalem: hm.format(new Date(x)) };
const resolveSrc = s => s.shared ? { ...C.D.sharedSources[s.shared], quote: s.quote } : s;
const src = s => { const r = resolveSrc(s); return { ref: r.ref, url: r.url || null, quote: r.quote || null, verified: !!r.verified }; };

function hebrewDate(d, lang) {
  const h = C.heb(d);
  const he = lang === 'he' || lang === 'yi';
  const month = he ? h.month : ((C.MONTHS_LAT[lang] || C.MONTHS_LAT.en)[h.monthEn] || h.monthEn);
  return {
    day: h.day, month: h.monthEn, year: h.year,
    hebrew: `${C.gem(h.day)} ${h.month} ${C.gem(h.year)}`,
    label: he ? `${C.gem(h.day)} ${month} ${C.gem(h.year)}` : `${h.day} ${month} ${h.year}`,
  };
}

function ruleOut(r, a, Z, lang) {
  if (!r) return null;
  const x = C.earliest(a, Z);
  const tr = (r.i18n && r.i18n[lang]) || {};
  return {
    ...time(x),
    zman: r.zman || null,
    hours: r.hour ?? null,
    after: r.after || null,
    nightBefore: C.NIGHT.includes(r.zman),
    display: tr.display || r.display || null,
    note: tr.note || r.note || null,
    sources: (r.sources || []).map(src),
  };
}

// activity.latest: {zman, nextDay?, sources}; nextDay means the zman of the following morning (e.g. until dawn).
function latestOut(a, d, o) {
  const r = a.latest; if (!r) return null;
  const Zl = C.zmanim(r.nextDay ? utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) : d, o.method, o.alot);
  return { ...time(Zl[r.zman]), zman: r.zman, nextDay: !!r.nextDay, sources: (r.sources || []).map(src) };
}

// One day: Hebrew date, day types, Jerusalem times and the service in order.
function day(d, o, full) {
  C.setLang(o.lang);
  const info = C.dayInfo(d);
  C.setDay(info);
  const Z = C.zmanim(d, o.method, o.alot);
  const all = C.schedule(info);
  const list = all.filter(a => a.kind !== 'note'), notes = all.filter(a => a.kind === 'note');
  const off = C.blocked ? C.blocked(info) : [];
  const out = {
    date: iso(d),
    weekday: info.wd,
    hebrewDate: hebrewDate(d, o.lang),
    dayTypes: [...info.types],
    labels: info.labels.map(l => C.tl('labels', l[1])),
    url: pageUrl(d),
    count: list.length,
  };
  if (!full) { out.services = list.map(a => ({ id: a.id, title: C.c(a, 'title'), kind: a.kind || 'fixed', special: C.isExtra(a), time: time(C.earliest(a, Z))?.jerusalem ?? null })); return out; }
  out.method = { hours: o.method, alot: o.alot };
  // The Hebrew day of this date begins at nightfall on the evening before and ends at nightfall this evening.
  out.hebrewDay = { begins: time(Z['night-start']), sunset: time(Z.shkia), ends: time(Z.tzeit) };
  out.zmanim = Object.fromEntries([...C.ZKEYS, 'chatzot-layla', 'night-start'].map(k => [k, time(Z[k])]));
  out.phases = C.D.phases.filter(p => list.some(a => a.phase === p.id)).map(p => ({ id: p.id, title: C.c(p, 'title'), sub: C.c(p, 'sub') }));
  out.services = list.map((a, i) => ({
    n: i + 1,
    id: a.id,
    phase: a.phase,
    title: C.c(a, 'title'),
    summary: C.c(a, 'summary'),
    detail: C.c(a, 'detail'),
    place: C.c(a, 'place'),
    who: C.c(a, 'who'),
    icon: a.icon,
    kind: a.kind || 'fixed',
    special: C.isExtra(a),
    window: a.window || null,
    restrictions: restrictions(a, o.lang),
    url: pageUrl(d, a.id),
    follows: a.seq ? ((C.stand && C.stand(a.seq.after)) || C.byId[a.seq.after] || {}).id || null : null,
    earliest: ruleOut(C.rule(a), a, Z, o.lang),
    usual: time(C.usual(a, Z)),
    latest: latestOut(a, d, o),
    sources: a.sources.map(src),
    learnMore: a.learnMore || [],
    media: a.media || [],
    textStatus: a.textStatus || null,
  }));
  out.notes = notes.map(a => ({ id: a.id, title: C.c(a, 'title'), summary: C.c(a, 'summary'), restrictions: restrictions(a, o.lang), sources: a.sources.map(src), url: pageUrl(d, a.id) }));
  out.notToday = off.map(a => ({ id: a.id, title: C.c(a, 'title'), kind: a.kind || 'fixed', restrictions: restrictions(a, o.lang), sources: a.sources.map(src) }));
  out.copyright = '© 2026 Shertz Consulting';
  return out;
}

function activity(a, lang) {
  return {
    id: a.id, phase: a.phase, order: a.order, days: a.days, replaces: a.replaces || [],
    title: C.c(a, 'title'), summary: C.c(a, 'summary'), detail: C.c(a, 'detail'), place: C.c(a, 'place'), who: C.c(a, 'who'),
    icon: a.icon, kind: a.kind || 'fixed', window: a.window || null, notOn: a.notOn || [], years: a.years || null,
    restrictions: restrictions(a, lang), sources: a.sources.map(src), learnMore: a.learnMore || [], media: a.media || [], textStatus: a.textStatus || null,
  };
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Allow-Headers': '*' };
function json(body, status = 200, maxAge = 3600) {
  return new Response(JSON.stringify(body, null, 1), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${maxAge}`, ...CORS },
  });
}
const err = (status, message) => json({ error: message }, status, 60);

function index() {
  const b = `${SITE}/api/${VERSION}`;
  return {
    name: 'לוח המקדש · Luach HaMikdash API', version: VERSION, docs: 'https://github.com/lshertz/luach-hamikdash/blob/main/docs/api.md',
    endpoints: {
      today: `${b}/today`,
      day: `${b}/day/YYYY-MM-DD`,
      hebrew: `${b}/hebrew/YEAR/MONTH/DAY`,
      month: `${b}/month/YYYY-MM`,
      range: `${b}/range?from=YYYY-MM-DD&to=YYYY-MM-DD`,
      activities: `${b}/activities`,
      dedications: `${b}/dedications?date=YYYY-MM-DD`,
      activity: `${b}/activities/{id}`,
      link: `${SITE}/day/YYYY-MM-DD`,
    },
    parameters: { lang: LANGS, method: Object.keys(C.METHODS), alot: Object.keys(C.ALOTS) },
  };
}

function api(path, url) {
  const o = options(url);
  let m;
  if (path === '' || path === '/') return json(index(), 200, 86400);
  if (path === '/today') return json(day(todayJerusalem(), o, true), 200, 300);
  if ((m = /^\/day\/([^/]+)$/.exec(path))) {
    const d = parseDate(m[1]); if (!d) return err(400, 'Date must be YYYY-MM-DD');
    return json(day(d, o, true), 200, 86400);
  }
  if ((m = /^\/month\/(\d{4})-(\d{2})$/.exec(path))) {
    const y = +m[1], mo = +m[2] - 1; if (mo < 0 || mo > 11) return err(400, 'Month must be YYYY-MM');
    const days = []; for (let d = utc(y, mo, 1); d.getUTCMonth() === mo; d = utc(y, mo, d.getUTCDate() + 1)) days.push(day(d, o, false));
    return json({ month: `${m[1]}-${m[2]}`, days }, 200, 86400);
  }
  if (path === '/range') {
    const from = parseDate(url.searchParams.get('from')), to = parseDate(url.searchParams.get('to'));
    if (!from || !to) return err(400, 'from and to must be YYYY-MM-DD');
    const n = Math.round((to - from) / 864e5) + 1;
    if (n < 1 || n > MAX_RANGE) return err(400, `Range must be 1 to ${MAX_RANGE} days`);
    const full = url.searchParams.get('full') === '1';
    const days = []; for (let i = 0; i < n; i++) days.push(day(utc(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + i), o, full));
    return json({ from: iso(from), to: iso(to), days }, 200, 86400);
  }
  if ((m = /^\/hebrew\/(\d{4})\/([a-z0-9-]+)\/(\d{1,2})$/.exec(path))) {
    const d = fromHebrew(+m[1], m[2].toLowerCase(), +m[3]);
    if (!d) return err(400, 'No such Hebrew date. Use /hebrew/YEAR/MONTH/DAY, for example /hebrew/5787/kislev/25');
    return json(day(d, o, true), 200, 86400);
  }
  if (path === '/activities') { C.setLang(o.lang); return json({ phases: C.D.phases.map(p => ({ id: p.id, title: C.c(p, 'title'), sub: C.c(p, 'sub') })), activities: C.ACT.map(a => activity(a, o.lang)) }, 200, 86400); }
  if ((m = /^\/activities\/([a-z0-9-]+)$/.exec(path))) {
    const a = C.byId[m[1]]; if (!a) return err(404, 'No such activity');
    C.setLang(o.lang); return json(activity(a, o.lang), 200, 86400);
  }
  return err(404, 'Not found. See /api/v1 for the list of endpoints.');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // The admin panel and its API (signed-in only; see src/admin.js).
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return admin(request, env);
    // Dedications for one day, shown as the plaque beside the date.
    if (url.pathname === `/api/${VERSION}/dedications` && (request.method === 'GET' || request.method === 'HEAD')) return publicDedications(url, env);
    // Dedication requests from the form on the site (see src/admin.js).
    if (url.pathname === `/api/${VERSION}/dedication-requests`) return dedicationRequest(request, env, ctx);
    if (url.pathname.startsWith('/api/')) {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...CORS, 'Access-Control-Max-Age': '86400' } });
      if (request.method !== 'GET' && request.method !== 'HEAD') return err(405, 'Use GET');
      const p = url.pathname.slice(`/api/${VERSION}`.length);
      if (!url.pathname.startsWith(`/api/${VERSION}`) || (p && !p.startsWith('/'))) return err(404, 'Unknown API version. Use /api/v1');
      try { return api(p.replace(/\/$/, '') || '/', url); }
      catch (e) { return err(500, 'Internal error'); }
    }
    // Friendly day links for other calendars: /day/2026-12-01 opens that day on the site.
    const m = /^\/day\/(\d{4}-\d{2}-\d{2})\/?$/.exec(url.pathname);
    if (m && parseDate(m[1])) return Response.redirect(`${url.origin}/#d-${m[1].replace(/-/g, '')}`, 302);
    // The same by Hebrew date: /hebrew/5787/kislev/25.
    const h = /^\/hebrew\/(\d{4})\/([A-Za-z0-9-]+)\/(\d{1,2})\/?$/.exec(url.pathname);
    if (h) { const d = fromHebrew(+h[1], h[2].toLowerCase(), +h[3]); if (d) return Response.redirect(`${url.origin}/#d-${iso(d).replace(/-/g, '')}`, 302); }
    return env.ASSETS.fetch(request);
  },
};

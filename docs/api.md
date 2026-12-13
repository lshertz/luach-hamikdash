# לוח המקדש: public API

Other sites and calendar apps can link to a day on the site, or fetch the day's service as JSON. The API is free and needs no key. CORS is open to all origins.

Base URL: `https://luachhamikdash.org/api/v1`

## Linking to a day

The simplest way for another calendar to show the avodah of a day is a link:

```
https://luachhamikdash.org/day/2026-12-01
```

It opens the site on that day. A Hebrew date works too: `https://luachhamikdash.org/hebrew/5787/kislev/21`. So does the direct form `https://luachhamikdash.org/#d-20261201`.

### Adding a button to another calendar

A calendar site such as Hebcal or MyZmanim can put a button on each day that opens that day's service on לוח המקדש. Paste this where the site shows a day, and fill in the date that the visitor has selected:

```html
<!-- Button: the service in the Beit HaMikdash on the selected day -->
<a class="luach-hamikdash-btn" href="https://luachhamikdash.org/day/2026-12-01" target="_blank" rel="noopener"
   style="display:inline-block;padding:.45em .9em;border-radius:8px;background:#2C5A86;color:#fff;font:600 15px/1.2 system-ui,sans-serif;text-decoration:none">
  סדר העבודה בבית המקדש
</a>
```

If the site works with Hebrew dates, use the Hebrew-date link instead:

```html
<a class="luach-hamikdash-btn" href="https://luachhamikdash.org/hebrew/5787/kislev/21" target="_blank" rel="noopener">סדר העבודה בבית המקדש</a>
```

When the selected day changes in the page itself, set the link from a script:

```html
<a id="luachBtn" target="_blank" rel="noopener">סדר העבודה בבית המקדש</a>
<script>
  // Call this whenever the visitor picks a day. date is a JavaScript Date.
  function setLuachDay(date) {
    const ymd = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    document.getElementById('luachBtn').href = 'https://luachhamikdash.org/day/' + ymd;
  }
  setLuachDay(new Date());
</script>
```

To show a summary next to the button (for example the number of steps, or the day's special offerings), fetch `https://luachhamikdash.org/api/v1/day/YYYY-MM-DD` and use `labels`, `count` and `services`:

```html
<div id="luachSummary"></div>
<script>
  fetch('https://luachhamikdash.org/api/v1/day/2026-12-01?lang=en')
    .then(r => r.json())
    .then(d => {
      const special = d.services.filter(s => s.special).map(s => s.title);
      document.getElementById('luachSummary').textContent =
        d.hebrewDate.label + ': ' + d.count + ' steps' + (special.length ? ' · ' + special.join(', ') : '');
    });
</script>
```

## Endpoints

| Endpoint | Returns |
|---|---|
| `GET /api/v1` | A list of the endpoints and parameters |
| `GET /api/v1/today` | The full service for today's date in Jerusalem |
| `GET /api/v1/day/YYYY-MM-DD` | The full service for one day |
| `GET /api/v1/hebrew/YEAR/MONTH/DAY` | The same, by Hebrew date, e.g. `/hebrew/5787/kislev/25`. Months: `tishrei`, `cheshvan`, `kislev`, `tevet`, `shevat`, `adar`, `adar-1`, `adar-2`, `nisan`, `iyar`, `sivan`, `tamuz`, `av`, `elul`. In a leap year, `adar` means Adar II |
| `GET /api/v1/month/YYYY-MM` | A summary of every day in a secular month |
| `GET /api/v1/range?from=YYYY-MM-DD&to=YYYY-MM-DD` | A summary for up to 62 days. Add `&full=1` for the full service of each day |
| `GET /api/v1/activities` | Every activity in the calendar, with its sources |
| `GET /api/v1/activities/{id}` | One activity |
| `GET /api/v1/dedications?date=YYYY-MM-DD` | The dedications shown on that day: `{date, dedications: [{kind, name, nameLatin, byLine, start, end}]}`. `kind` is `memory` or `honor`. When there is none and the invitation is on, it also has `invite: {form: true, email}`. Cached for one minute |
| `POST /api/v1/dedication-requests` | Used by the site's "Dedicate a day" form (only while the invitation is on). JSON body: `kind`, `name`, `start`, `end`, `byLine`, `requester`, `email`, `phone`, `message`, `lang`. Answers `{ok: true}`, or `{error}` with `required`, `dates`, `tooMany` (3 per hour from one sender, 100 a day in all) or `closed`. Requests are stored for the admin panel only |

### Secular dates and the Hebrew day

A secular date stands for the Hebrew date whose daytime falls on it. For example, 2026-12-05 is 25 Kislev 5787. That Hebrew day begins at nightfall on the evening of 2026-12-04 and ends at nightfall on 2026-12-05. The response gives these times in `hebrewDay` (`begins`, `sunset`, `ends`).

The response lists the service of that Hebrew day, including what is done in the night at its start. Those steps are marked `nightBefore`, for example the reaping of the omer or the Yom Kippur lottery from midnight. Anything done after nightfall on the secular date belongs to the next Hebrew day, so it is in the response for the next secular date.

### Parameters

| Parameter | Values | Default |
|---|---|---|
| `lang` | `he`, `en`, `fr`, `es`, `yi` | `he` |
| `method` | `gra`, `mga` (how seasonal hours are counted) | `gra` |
| `alot` | `m72`, `m90`, `m96` (minutes before sunrise), `d161` (sun 16.1° below the horizon) | `m72` |

`lang` changes the labels and the month names. The content (titles, explanations, sources) stays in Hebrew unless the calendar has a reviewed translation in that language.

## A day

`GET /api/v1/day/2026-12-05?lang=en` returns (shortened):

```json
{
 "date": "2026-12-05",
 "weekday": 6,
 "hebrewDate": { "day": 25, "month": "Kislev", "year": 5787, "hebrew": "כ״ה כסלו תשפ״ז", "label": "25 Kislev 5787" },
 "dayTypes": ["all", "shabbat"],
 "labels": ["Shabbat"],
 "url": "https://luachhamikdash.org/#d-20261205",
 "count": 19,
 "method": { "hours": "gra", "alot": "m72" },
 "zmanim": {
  "alot": { "utc": "2026-12-05T03:12:…Z", "jerusalem": "05:12" },
  "netz": { "utc": "2026-12-05T04:24:…Z", "jerusalem": "06:24" }
 },
 "phases": [ { "id": "prep", "title": "הכנת המזבח", "sub": "…" } ],
 "services": [
  {
   "n": 1,
   "id": "terumat-hadeshen",
   "phase": "prep",
   "title": "תרומת הדשן",
   "summary": "…",
   "detail": "…",
   "place": "המזבח החיצון",
   "who": "הכהן שזכה בפייס",
   "icon": "fire",
   "special": false,
   "follows": null,
   "earliest": { "utc": "…", "jerusalem": "05:12", "zman": "alot", "hours": null, "after": null, "nightBefore": false, "display": "…", "note": null, "sources": [] },
   "usual": null,
   "sources": [ { "ref": "משנה תמיד א, ב", "url": "https://www.sefaria.org/Mishnah_Tamid.1.2?lang=he", "quote": "…", "verified": true } ],
   "learnMore": [ { "title": "תרומת הדשן", "url": "https://wiki.temple.org.il/…", "by": "ויקימקדש (מכון המקדש)" } ],
   "media": [],
   "textStatus": "draft"
  }
 ],
 "copyright": "© 2026 Shertz Consulting"
}
```

- `services` are in the order they were done. `special` is true for a step that is not part of every day.
- `kind` is `fixed` for the set order of the day, and `yachid` for offerings brought by individuals, which had no fixed place in that order. Where the sources give a time range, it is in `window`. `restrictions` lists the day rules that apply to the step.
- `url` on each service opens that step on the site.
- `notes` are things that applied that day without being a step of the service (for example, separating terumot and maasrot).
- `notToday` lists the offerings and tasks that may not be done on that day (for example, a private offering on Shabbat), with the reason in `restrictions` and its sources.
- `earliest` is the earliest time the step could be done on that date in Jerusalem. `after` names the step it must follow, and the time is then a lower bound. `follows` is set for the steps of the set order of the service, as the Rambam rules (Temidin uMusafin 6): it names the step that comes just before. These steps have no time of their own, so the site shows them as "after" that step, and their `earliest` is only the time at which the order begins. `usual` is the usual time, where the sources give one. `latest` is the last time it may be done, where the sources give one; `nextDay: true` means it runs into the following night, until that time (for example, burning fats and limbs until dawn).
- `zmanim` gives `alot`, `netz`, `chatzot`, `mincha-gedola`, `shkia`, `tzeit`, and for the night before, `chatzot-layla` and `night-start`.
- Times are in two forms: `utc` (ISO 8601) and `jerusalem` (HH:MM, Israel time). Sun times are computed for Jerusalem and are accurate to about a minute.
- `textStatus` is `draft` until the explanation has been checked against the sources.

## A month or range (summary)

Each day in `month` and `range` has `date`, `weekday`, `hebrewDate`, `dayTypes`, `labels`, `url`, `count`, and `services` as a short list of `{id, title, kind, special, time}`.

## Errors and caching

Errors come back as `{"error": "…"}` with status 400 (bad date) or 404 (unknown path or activity). Responses can be cached: a day, month or range for a day, `today` for five minutes.

## How it is built

The API is a Cloudflare Worker (`src/worker.js`) in front of the static site. It does not keep its own copy of the calendar. Before each deploy, `scripts/build-core.mjs` copies the data block and the day logic (the code between `@core:begin` and `@core:end` in `public/index.html`) into `src/generated/core.js`. The page and the API therefore always give the same days, order and times.

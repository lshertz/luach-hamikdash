# לוח המקדש: data format

The page (`public/index.html`) renders whatever is in its embedded JSON (`<script id="data">`).

## Activity
| field | meaning |
|---|---|
| `id` | stable kebab-case id, e.g. `terumat-hadeshen` |
| `title` | Hebrew name shown on the card |
| `phase` | one of `prep`, `shachar`, `musaf`, `erev` (groups on the page; can add more) |
| `order` | number; sort key within its phase (the page sorts by phase first, then order). Regular `tamid-erev` is 620 and `ketoret-erev` 680 and `hadlakat-nerot` 685 so Yom Kippur and erev Pesach steps slot around them |
| `days` | day types that include it: `all`, `shabbat`, `roshchodesh`, `chag`, or a specific day: `rosh-hashana`, `yom-kippur`, `erev-pesach`, `erev-shvii-pesach`, `omer`, `sukkot`, `pesach`, `shavuot`, `shemini-atzeret`, `shvii-pesach`, `chol-hamoed-pesach`, `chol-hamoed-sukkot` (plain `chol-hamoed` is ambiguous, so it was split when merging) |
| `icon` | `fire`, `wood`, `altar`, `menorah`, `incense`, `lamb`, `flour`, `bread`, `wine`, `moon` |
| `place`, `who` | where in the Mikdash, who performs it |
| `summary` | one or two sentences for the card |
| `detail` | longer explanation for the detail panel |
| `textStatus` | `draft` until the explanation is checked against sources, then `reviewed` |
| `sources` | list of `{ref, url, quote, verified}`; `ref` in Hebrew (e.g. `משנה תמיד א, ב`), `url` to the text (Sefaria preferred), `quote` short exact quote, `verified: true` only if checked against the text |
| `replaces` | optional list of ids this activity hides on the days it applies (e.g. `yk-tamid-shachar` replaces the regular morning steps on Yom Kippur) |
| `learnMore` | list of `{title, url, by}` explanation links; primary explanation source is ויקימקדש (wiki.temple.org.il). Shown first in the detail panel |
| `earliest` | earliest time for this step: `{zman, hours?, ref, url, quote, verified}`. `zman` is one of `alot`, `netz`, `chatzot`, `mincha-gedola`, `shkia`, `tzeit`, `chatzot-layla` (the night before), `night-start` (tzeit of the previous evening), or `hour` with `hours` = seasonal hours after netz (e.g. 6.5, 7.5). The page computes the clock time for Jerusalem each day |
| `seq` | optional, for the steps of the set order of the service, as the Rambam rules (הלכות תמידין ומוספין ו, כרבנן; it differs from Abaye's order in בבלי יומא לג, א only on the lamps, the blood and the incense): `{after: id, clock?: true}`. `after` is the step that comes just before. The card then shows "אחרי …" instead of a clock time, because the step has no time of its own; `clock: true` also shows the step's own earliest time (used for the slaughter of the Tamid, which may not be done before it is light). The detail panel lists the whole order with this step marked |
| `earliestOn` | optional per-day overrides: `{"erev-pesach": {...}, "yom-kippur": {...}}` in the same shape |
| `media` | list of `{kind:"video", title, url, by}` (traditional sources only) |

A source used by many activities can go in `sharedSources` and be referenced as `{"shared":"yoma33a","quote":"..."}`.

## Sources

Sefaria links are stored with `?lang=he` and never point to source sheets or modern commentary. In the English, French and Spanish interface the page opens them bilingual (`?lang=bi`).

## Languages

Interface strings live in the page's `I18N` and `SITE` tables (he, en, fr, es, yi). Content stays in Hebrew unless a reviewed translation is supplied per object:
- on activities: `i18n: {en: {title, summary, detail, place, who}, fr: {...}}`
- on phases: `i18n: {en: {title, sub}}`
- on earliest-time rules: `i18n: {en: {display, note}}`

All 64 activities, the phases and the earliest-time rules have English (`en`). The English follows the terms of Orthodox translations on Sefaria: the Koren Talmud Bavli (William Davidson edition), Rabbi Eliyahu Touger's Mishneh Torah (Moznaim) and the Koren Jerusalem Bible. Source references are shown in English, derived from the Hebrew `ref` (for example `משנה יומא ג, ה` → Mishnah Yoma 3:5); quotations stay in Hebrew.

Hebrew content fields must be in Hebrew.

## Printing

Day and month sheets each fit one page. The paper is US Letter for visitors in the United States (locale region US and a US time zone) and A4 everywhere else; the viewer can choose A4 or Letter in settings.

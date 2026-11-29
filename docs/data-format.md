# לוח המקדש — data format for the calendar page (v1)

The page (`calendar/luach-hamikdash.html`) renders whatever is in its embedded JSON (`<script id="data">`). Research output can be dropped in as a list of activities in this shape.

## Activity
| field | meaning |
|---|---|
| `id` | stable kebab-case id, e.g. `terumat-hadeshen` |
| `title` | Hebrew name shown on the card |
| `phase` | one of `prep`, `shachar`, `musaf`, `erev` (groups on the page; can add more) |
| `order` | number; sort key within its phase (the page sorts by phase first, then order). Regular `tamid-erev` is 620 and `ketoret-hadlaka` 680 so Yom Kippur and erev Pesach steps slot around them |
| `days` | day types that include it: `all`, `shabbat`, `roshchodesh`, `chag`, or a specific day: `rosh-hashana`, `yom-kippur`, `erev-pesach`, `omer`, `sukkot`, `pesach`, `shavuot`, `shemini-atzeret`, `shvii-pesach`, `chol-hamoed-pesach`, `chol-hamoed-sukkot` (plain `chol-hamoed` is ambiguous, so it was split when merging) |
| `icon` | `fire`, `wood`, `altar`, `menorah`, `incense`, `lamb`, `flour`, `bread`, `wine`, `moon` |
| `place`, `who` | where in the Mikdash, who performs it |
| `summary` | one or two sentences for the card |
| `detail` | longer explanation for the detail panel |
| `textStatus` | `draft` until the explanation is checked against sources, then `reviewed` |
| `sources` | list of `{ref, url, quote, verified}`; `ref` in Hebrew (e.g. `משנה תמיד א, ב`), `url` to the text (Sefaria preferred), `quote` short exact quote, `verified: true` only if checked against the text |
| `replaces` | optional list of ids this activity hides on the days it applies (e.g. `yk-tamid-shachar` replaces the regular morning steps on Yom Kippur) |
| `learnMore` | list of `{title, url, by}` explanation links; primary explanation source is ויקימקדש (wiki.temple.org.il), approved by Larry. Shown first in the detail panel |
| `earliest` | earliest time for this step: `{zman, hours?, ref, url, quote, verified}`. `zman` is one of `alot`, `netz`, `chatzot`, `mincha-gedola`, `shkia`, `tzeit`, `chatzot-layla` (the night before), `night-start` (tzeit of the previous evening), or `hour` with `hours` = seasonal hours after netz (e.g. 6.5, 7.5). The page computes the clock time for Jerusalem each day |
| `earliestOn` | optional per-day overrides: `{"erev-pesach": {...}, "yom-kippur": {...}}` in the same shape |
| `media` | list of `{kind:"video", title, url, by}` (traditional sources only) |

A source used by many activities can go in `sharedSources` and be referenced as `{"shared":"yoma33a","quote":"..."}`.

## Already in the prototype (verified against Sefaria on 2026-11-29)
Morning order follows Yoma 33a (Abaye). Verified refs: Yoma 33a; Mishnah Tamid 1:2; Exodus 30:7–8; Numbers 28:3–15; Leviticus 24:8. Explanatory text is draft. Chag musaf, Yom Kippur avodah, korban pesach and omer are placeholders with no sources.

## Merged 2026-11-29
The 34 activities from `research/temple-service-activities.json` are now in the page (50 total). Removed my placeholders for chag musaf, Yom Kippur, korban pesach, omer, and replaced my bazichin card with the research thread's lechem hapanim + bezichin cards.

Sefaria links point to the Hebrew text only (`?lang=he`), never translations, sheets or modern commentary.

Zmanim defaults in the page (design guesses awaiting Larry): seasonal hours sunrise→sunset (GRA); alot = sun 16.1° below horizon; tzeit = 8.5° below.

## Languages (2026-11-29)
Interface strings live in the page's `I18N` table (he, en, fr, es, yi; fr/es/yi drafts need native review). Content stays Hebrew unless a reviewed translation is supplied per object: `i18n: {en: {title, summary, detail, place, who}, fr: {...}}` on activities, `i18n: {en: {title, sub}}` on phases, `i18n: {en: {display, note}}` on earliest rules. Hebrew content fields must be Hebrew; put English notes under `i18n.en`.

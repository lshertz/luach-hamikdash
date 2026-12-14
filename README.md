# לוח המקדש · Luach HaMikdash

A Hebrew calendar of the service in the Beit HaMikdash. For each day (weekday, Shabbat, Rosh Chodesh, the chagim and Yom Kippur) it shows the steps in order. A step governed by a time of day shows the earliest time it could be done in Jerusalem on that date; a step in the set order of the service shows the step it follows (Rambam, Temidin uMusafin 6). Every step links to its sources and to an explanation.

The project is dedicated in memory of:

- יעקב פסח חזקיהו בן קלמן זאב ופייגע שארץ ז״ל
- שרה יוכבד בת אליהו יהודה וגולדה ריבה שארץ ז״ל
- מאיר בן הרב שלום ומזל שמעי ז״ל
- שושנה בת אהרון ושרה שמעי ז״ל

## What is here

`public/index.html` is the whole site: a home page and the calendar. It is one self-contained file with no build step. All the data is in the page, in the JSON block `<script type="application/json" id="data">`.

- **Routes:** `#home` (the default) is the home page, `#d-YYYYMMDD` is a day and `#m-YYYYMMDD` is a month.
- **Languages:** the interface is in Hebrew, English, French, Spanish and Yiddish. The French, Spanish and Yiddish strings are drafts that still need review by native speakers. The content stays in Hebrew unless a reviewed translation is supplied.
- **Settings** (saved in the browser): language, showing the secular date (off by default), the zmanim method, the definition of dawn, and a mode that compares two methods side by side.
- **Printing:** a day or a month can be printed on A4.

## Sources policy

Only traditional sources are used. Classical texts (Mishnah, Gemara, Rambam and so on) link to their Hebrew text on Sefaria. Explanations link to ויקימקדש (wiki.temple.org.il). A source is marked as verified only once it has been checked against the text. Explanations marked as drafts have not been reviewed yet.

## Data format

Each activity has: `id`, `title`, `phase`, `order`, `days`, `icon`, `place`, `who`, `summary`, `detail`, `textStatus`, `sources[]`, `learnMore[]`, `earliest`, `earliestOn`, `replaces`, `media[]`, and `i18n`. The full description is in [docs/data-format.md](docs/data-format.md).

## API

Other calendars can link to a day (`https://luachhamikdash.org/day/2026-12-01`) or fetch its service as JSON (`https://luachhamikdash.org/api/v1/day/2026-12-01`). See [docs/api.md](docs/api.md).

## Dedications and the admin panel

A day can be dedicated in memory or in honor of someone. The dedication shows as a plaque beside the date, in every language, and is printed on the day sheet. Days with no dedication show nothing, or a small "Dedicate this day" invitation if it is turned on. Its button opens a form where visitors request a dedication; requests go to the admin panel (and by email, if set up).

The admin panel at `/admin` edits:
- **Dedications**, kept in a Cloudflare D1 database (`migrations/`), live immediately.
- **Requests** sent from the dedication form, which can be turned into a dedication in one click.
- **The service text** of each step (title, summary, details, place, who, in every language), its sources, explanation links and videos. Each save is a commit to `main` with the reason and the halachic source in the commit message, so every correction has a history and can be undone. The site updates about a minute later.

Only signed-in admins can open it (Cloudflare Access, checked again by the Worker). Setup steps are in [docs/admin.md](docs/admin.md).

## Deployment (Cloudflare Workers)

`public/index.html` is the whole site, and `wrangler.jsonc` tells Cloudflare to serve the `public` folder. A small Worker (`src/worker.js`) answers the API and `/day/` links. Before each deploy, Wrangler runs `node scripts/build-core.mjs`, which copies the page's data and day logic for the API. In the page, keep the code between `@core:begin` and `@core:end` free of DOM code.

- In Cloudflare, go to Workers & Pages → Create → **Import a repository**, then pick this repository.
- Leave the build command empty. The deploy command is `npx wrangler deploy`.
- Every push to `main` deploys to production.

Only `public/` is served; the README and `docs/` are not published.

Domain: `luachhamikdash.org`.

© 2026 Shertz Consulting

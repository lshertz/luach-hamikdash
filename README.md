# לוח המקדש · Luach HaMikdash

A Hebrew calendar of the service in the Beit HaMikdash. For each day (weekday, Shabbat, Rosh Chodesh, the chagim and Yom Kippur) it shows the steps in order, with the earliest time each could be done in Jerusalem on that date. Every step links to its sources and to an explanation.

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

## Deployment (Cloudflare Workers, static assets)

The site is static: `public/index.html` is the whole site, and `wrangler.jsonc` tells Cloudflare to serve the `public` folder. Nothing needs to be built.

- In Cloudflare, go to Workers & Pages → Create → **Import a repository**, then pick this repository.
- Leave the build command empty. The deploy command is `npx wrangler deploy`.
- Every push to `main` deploys to production.

Only `public/` is served; the README and `docs/` are not published.

Domain: `luachhamikdash.org`.

© 2026 Shertz Consulting

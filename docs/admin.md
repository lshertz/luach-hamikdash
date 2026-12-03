# Admin panel: setup and use

The admin panel is at `https://luachhamikdash.org/admin`. It is served by the Worker (`src/admin.js`, `src/admin.html`), not from `public/`.

## How it works

| What | Stored in | When it goes live |
|---|---|---|
| Dedications and the "Dedicate this day" invitation | Cloudflare D1 database `luach-hamikdash` (binding `DB`) | Immediately (the site caches a day's dedications for one minute) |
| Service text, sources, explanation links, videos | `public/index.html` on GitHub, as a commit to `main` | About a minute later, after Cloudflare redeploys |

Each text correction asks for two things, which go into the commit message: what changed and why, and the halachic source or authority. The history of every change is on GitHub under the commits of `public/index.html`, and any change can be reverted there.

Private notes on dedications (contact details, payment) are only shown in the admin panel. The public API never returns them.

## Security

1. **Cloudflare Access** protects the path `/admin` (and everything under it) on `luachhamikdash.org` and `www.luachhamikdash.org`. Only the email addresses in its policy can sign in.
2. **The Worker checks again.** Every admin request must carry a valid Access token for this application (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` in `wrangler.jsonc`). If these are empty, the admin panel is closed to everyone. If `ADMIN_EMAILS` is set (comma-separated), only those emails are let in.
3. The GitHub key is a Worker **secret** (`GITHUB_TOKEN`), set in the Cloudflare dashboard. It is never in the repository. It should be a fine-grained token limited to this repository with only "Contents: read and write".

## One-time setup

The D1 database exists and its tables are created (`migrations/0001_dedications.sql`).

### 1. Protect /admin with Cloudflare Access

1. Cloudflare dashboard → **Zero Trust** → **Access controls** → **Applications** → **Create new application** → **Self-hosted and private**.
2. **Add public hostname**: domain `luachhamikdash.org`, path `admin`. Add a second hostname: subdomain `www`, domain `luachhamikdash.org`, path `admin`.
3. **Access policy**: Allow, Include → Emails → your email address.
4. **Login method**: Cloudflare (your Cloudflare account) or One-time PIN (a code by email).
5. Save. Then open the application and copy its **Application Audience (AUD) Tag**. Your team domain is under **Zero Trust → Settings** (it looks like `https://yourteam.cloudflareaccess.com`).
6. Put both in `wrangler.jsonc` under `vars` (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`) and push.

### 2. Allow the panel to save text to GitHub

1. GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Repository access: **Only select repositories** → `lshertz/luach-hamikdash`. Permissions → Repository permissions → **Contents: Read and write**. Choose the longest expiration you are comfortable with, and note the date.
3. Cloudflare dashboard → **Workers & Pages** → `luach-hamikdash` → **Settings** → **Variables and Secrets** → **Add** → type **Secret**, name `GITHUB_TOKEN`, paste the token → **Deploy**.

When the token expires, the panel says so when you save; make a new one and replace the secret.

## Local development

`npx wrangler dev` runs the site and the panel at `http://localhost:8787`. To open the panel locally without Access, create a file `.dev.vars` (it is ignored by git) with:

```
DEV_ADMIN_EMAIL=you@example.org
```

This only works on `localhost`. Create the local tables once with `npx wrangler d1 migrations apply luach-hamikdash --local`. Text edits made locally go to the real GitHub repository if `GITHUB_TOKEN` is also in `.dev.vars`, so leave it out unless you mean to publish.

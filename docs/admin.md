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

The layers, from the outside in: two-factor on the Cloudflare and GitHub accounts; Cloudflare Access with a passkey or security key on every login; the Worker's own check of the Access token; and a recoverable history for everything the panel can change (every text change is a GitHub commit; D1 can be restored to any point in the last 7 days on the free plan, [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)).

1. **Cloudflare Access** protects the path `/admin` (and everything under it) on `luachhamikdash.org` and `www.luachhamikdash.org`. Only the email addresses in its policy can sign in.
2. **The Worker checks again.** Every admin request must carry a valid Access token for this application (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` in `wrangler.jsonc`). If these are empty, the admin panel is closed to everyone. If `ADMIN_EMAILS` is set (comma-separated), only those emails are let in.
3. The GitHub key is a Worker **secret** (`GITHUB_TOKEN`), set in the Cloudflare dashboard. It is never in the repository. It should be a fine-grained token limited to this repository with only "Contents: read and write".

## One-time setup

The D1 database exists and its tables are created (`migrations/0001_dedications.sql`).

### 0. Lock the accounts behind the panel first

Anyone who controls your Cloudflare or GitHub account controls the site, whatever the panel does. Before anything else:

- **Cloudflare:** My Profile → Authentication → turn on two-factor authentication, preferably with a security key or passkey, and save the backup codes somewhere safe.
- **GitHub:** Settings → Password and authentication → two-factor authentication, again preferably with a passkey or security key.

### 1. Protect /admin with Cloudflare Access and a second factor

1. **Turn on MFA for Access** (once for the account): Cloudflare dashboard → **Zero Trust** → **Access controls** → **Access settings** → **Allow multi-factor authentication (MFA)**. Select **Biometrics** (Windows Hello, Touch ID, Face ID) and **Security key**. These are passkey-style methods that a fake login page cannot trick you into handing over. Leave **Authenticator application** off unless you have no device with biometrics or a key. Save. [Docs](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/independent-mfa/)
2. **Create the application**: **Access controls** → **Applications** → **Create new application** → **Self-hosted and private**.
3. **Add public hostname**: domain `luachhamikdash.org`, path `admin`. Add a second hostname: subdomain `www`, domain `luachhamikdash.org`, path `admin`.
4. **Access policy**: Allow, Include → Emails → your email address only.
5. **Login method**: **Cloudflare** (your Cloudflare account, which now has its own two-factor). Turn off One-time PIN for this application: a code by email is only as safe as your mailbox.
6. **MFA for this application**: in the application's **Authentication** → **MFA** tab, choose **Custom MFA settings**, allow **Biometrics** and **Security key**, and set **Authentication duration** to **Require every login**. [Docs](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/mfa-requirements/)
7. **Session duration** of the application: **1 hour** (or shorter). After that you sign in again.
8. Save. Open `https://<your-team>.cloudflareaccess.com/AddMfaDevice` and enroll **two** authenticators, for example Windows Hello on your PC and your phone or a security key, so that losing one device does not lock you out.
9. Open the application and copy its **Application Audience (AUD) Tag**. Your team domain is under **Zero Trust → Settings** (it looks like `https://yourteam.cloudflareaccess.com`). Send both to be added to `wrangler.jsonc` under `vars` (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`); they are not secret.

### 2. Allow the panel to save text to GitHub

1. GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Repository access: **Only select repositories** → `lshertz/luach-hamikdash`. Permissions → Repository permissions → **Contents: Read and write**, nothing else. Choose an expiration (for example 90 days) and note the date. The key can then only change files in this one repository, and every change it makes is a visible commit that can be reverted.
3. Cloudflare dashboard → **Workers & Pages** → `luach-hamikdash` → **Settings** → **Variables and Secrets** → **Add** → type **Secret**, name `GITHUB_TOKEN`, paste the token → **Deploy**.

When the token expires, the panel says so when you save; make a new one and replace the secret.

## Local development

`npx wrangler dev` runs the site and the panel at `http://localhost:8787`. To open the panel locally without Access, create a file `.dev.vars` (it is ignored by git) with:

```
DEV_ADMIN_EMAIL=you@example.org
```

This only works on `localhost`. Create the local tables once with `npx wrangler d1 migrations apply luach-hamikdash --local`. Text edits made locally go to the real GitHub repository if `GITHUB_TOKEN` is also in `.dev.vars`, so leave it out unless you mean to publish.

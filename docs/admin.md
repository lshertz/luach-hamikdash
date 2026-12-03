# Admin panel: setup and use

The admin panel is at `https://luachhamikdash.org/admin`. It is served by the Worker (`src/admin.js`, `src/admin.html`), not from `public/`.

## How it works

| What | Stored in | When it goes live |
|---|---|---|
| Dedications and the "Dedicate this day" invitation | Cloudflare D1 database `luach-hamikdash` (binding `DB`) | Immediately (the site caches a day's dedications for one minute) |
| Dedication requests sent from the site's form | The same D1 database (table `dedication_requests`), and an email to you if `NOTIFY_TO` is set | Immediately, in the **Requests** tab |
| Service text, sources, explanation links, videos | `public/index.html` on GitHub, as a commit to `main` | About a minute later, after Cloudflare redeploys |

Each text correction asks for two things, which go into the commit message: what changed and why, and the halachic source or authority. The history of every change is on GitHub under the commits of `public/index.html`, and any change can be reverted there.

Private notes on dedications (contact details, payment) are only shown in the admin panel. The public API never returns them.

## Security

The layers, from the outside in: two-factor on the Cloudflare and GitHub accounts; Cloudflare Access with a second factor (biometrics, an authenticator app or a security key); the Worker's own check of the Access token; and a recoverable history for everything the panel can change (every text change is a GitHub commit; D1 can be restored to any point in the last 7 days on the free plan, [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)).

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

These are the screens as they appeared in December 2026. Cloudflare renames things from time to time; the linked docs have the current names.

**a. Turn on Zero Trust (once).** Cloudflare dashboard → **Zero Trust**. It asks you to choose a plan: pick **Free** (free for up to 50 users, no charge). Choose a team name; it becomes your team domain, `https://<team>.cloudflareaccess.com`. The name is never shown to visitors.

**b. Allow MFA methods (once).** **Zero Trust** → **Access controls** → **Access settings** → **Allow multi-factor authentication (MFA)**. Tick **Biometrics** (Windows Hello, Touch ID, Face ID) and **Authenticator application** (codes from 1Password, Google Authenticator, Microsoft Authenticator or Authy). Tick **Security key** too if you have one. Set **Authentication duration** to the shortest value offered. Save. [Docs](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/independent-mfa/)

**c. Turn on the App Launcher (once).** This is the page where you register your MFA devices, and it is off by default. Without it, the first visit to /admin shows "No authentication methods set up" and the enrollment link says "Please contact your administrator to enable the Access App Launcher". **Access settings** → card **Manage your App Launcher** → **Manage**:
- **Policies**: add your own policy (see step d), so only you can open it.
- **Login methods / Authentication → Identity**: only the login method used for the admin application.
- **Authentication → MFA**: leave off. The App Launcher must open without MFA so you can register your first device; after that, Cloudflare asks for an existing device before any device can be added or removed. [Docs](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/app-launcher/)
- Save.

**d. Create the application.** **Access controls** → **Applications** → **Create new application** → **Self-hosted and private**.
- **Destinations**: domain `luachhamikdash.org`, path `admin`; add a second one with subdomain `www`, domain `luachhamikdash.org`, path `admin`. No separate admin subdomain is needed.
- **Policy**: **Create new policy**. Name it (for example "lms only"), Action **Allow**, Include → **Emails** → the email you use to log in to Cloudflare, nothing else. Policy session duration: **Same as application**.
- **Login method**: **Cloudflare** only. Turn off One-time PIN: a code by email is only as safe as your mailbox.
- **Authentication → MFA**: allow **Biometrics** and **Authenticator application** (and Security key if you have one). [Docs](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/mfa-requirements/)
- **Session duration** of the application: **30 minutes**. After that you sign in again.
- Save.

**e. Register your second factor.** Open `https://<team>.cloudflareaccess.com/AddMfaDevice`, sign in, and add at least one device:
- **Authenticator application**: scan the QR code with 1Password or a phone authenticator app and type the 6-digit code. Because 1Password syncs between computer and phone, losing one device does not lock you out.
- **Biometrics** (Windows Hello): if the 1Password browser extension is installed, it intercepts the passkey prompt and Windows Hello never appears. Either let 1Password save the passkey, or turn off the extension's passkey offer while you register Windows Hello.
- If you lose every device: **Zero Trust** → **Team & Resources** → **Users** → you → **MFA devices** → delete, then register again.

**f. Connect the Worker to the application.** Open the application and copy its **Application Audience (AUD) Tag**. Your team domain is under **Zero Trust → Settings**. Both go into `wrangler.jsonc` under `vars` (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`); they are not secret. (Done: team `throbbing-hat-9fbf`.)

### 2. Allow the panel to save text to GitHub

**a. Make the token.** Go to `https://github.com/settings/personal-access-tokens` → **Generate new token** (fine-grained).
- Name `luach-admin`, expiration 90 days (note the date).
- Repository access: **Only select repositories** → `lshertz/luach-hamikdash`.
- Permissions → **Contents: Read and write**, nothing else.
- **Generate token** and copy it. GitHub shows it once. Never paste it into a chat, an email or a file in the repository.

The key can only change files in this one repository, and every change it makes is a visible commit that can be reverted.

**b. Store it in Cloudflare as a secret.** Cloudflare dashboard → **Workers & Pages** → `luach-hamikdash` → **Settings** tab.
- Use the box at the **top** of the page, **Runtime variables and secrets** (tab **Production**). **Not** the "Variables and secrets" box further down under **Builds**: that one is only used while the site builds, and the panel cannot see it.
- Click **+ Add variable**. Leave **Production** ticked. Key `GITHUB_TOKEN`, paste the token as Value, and **tick the Secret checkbox** at the right end of the Value row. Click **Add variable and deploy**.
- Check: the row must read **Secret · GITHUB_TOKEN · Value encrypted**. If any characters of the token are visible, it was saved as plain text: delete it, delete the token on GitHub, and start again with a new one.
- If an orange note says "Update your Wrangler configuration with these changes", ignore it. Never put the token in `wrangler.jsonc`, which is public. Secrets set in the dashboard survive every deploy; plain text variables do not. [Docs](https://developers.cloudflare.com/workers/configuration/secrets/)

When the token expires, the panel says so when you save: make a new one and replace the secret (pencil icon on the row).

### 3. Get an email for each dedication request (optional)

When the invitation is on, its **Dedicate** button opens a form. Each request is saved in the **Requests** tab. To also get an email for each one:

1. The address that receives it must be a **verified destination address** in Email Routing (**Compute → Email Service → Email Routing → Destination Addresses**). The address that `dedications@luachhamikdash.org` forwards to already is.
2. Cloudflare dashboard → **Workers & Pages** → `luach-hamikdash` → **Settings** → top box **Runtime variables and secrets** → **+ Add variable**. Key `NOTIFY_TO`, value that address, tick **Secret** (it keeps your personal address out of the public repository) → **Add variable and deploy**.

The email comes from `dedications@luachhamikdash.org` (the `DEDICATIONS_EMAIL` setting in `wrangler.jsonc`). Pressing **Reply** answers the visitor directly. Sending to your own verified address is free on every plan ([Cloudflare docs](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/#destination-addresses)). The Invitation tab says whether email notifications are on.

Protection against automated spam: a hidden field that people never fill in, a minimum time to fill in the form, and a limit of 3 requests per hour from one sender and 100 a day in all. Visitors' contact details are only shown in the admin panel.

### 4. Test

Open `https://luachhamikdash.org/admin`, sign in with Cloudflare, give the second factor. In **Service text**, the list of services should load (that proves the GitHub token works). In **Dedications**, add one for today, check the plaque on the site, then delete it.

## Local development

`npx wrangler dev` runs the site and the panel at `http://localhost:8787`. To open the panel locally without Access, create a file `.dev.vars` (it is ignored by git) with:

```
DEV_ADMIN_EMAIL=you@example.org
```

This only works on `localhost`. Create the local tables once with `npx wrangler d1 migrations apply luach-hamikdash --local`. Text edits made locally go to the real GitHub repository if `GITHUB_TOKEN` is also in `.dev.vars`, so leave it out unless you mean to publish.

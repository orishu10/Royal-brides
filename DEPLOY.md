# Go-live guide – Royal Brides

A step-by-step document. Each step says who does it: **[You]** = an action in your own account/dashboard, **[Claude]** = something I can do/check.
Recommended order: 1 → 9. Until step 8 the old Wix site keeps working as usual.

> Expected monthly cost: Render Starter (~$7). Everything else is in the free tier.

---

## 0. Before anything else – urgent fix in Wix [You]
Until the move, the old site exposes personal information (see PLAN.md, section 0):
- Wix → CMS → **Submissions** → More actions → **Permissions**: read / update / delete = **Admin**. Add = Anyone.
- The "Kallah Page (Submissions Item)" page → Permissions → **Members only**, and SEO → **do not show in search engines**.

---

## 1. Neon – the database [You]
1. https://neon.tech → Sign up (with the organization's email).
2. **New project**: name `royal-brides`, Postgres **17**, Region **AWS Europe Central (Frankfurt)** – next to the Render server.
3. Dashboard → **Connect** → copy the **direct** connection string (without `-pooler` in the address), with `?sslmode=require`.
   This is the `DATABASE_URL`.

## 2. Cloudflare – files, backups and spam protection [You]
1. https://dash.cloudflare.com → Sign up.
2. **R2** → Enable (asks for a credit card; the first 10GB are free).
3. Create 2 buckets (Location: Automatic, **private** – do not turn on Public access):
   - `royal-brides-files` – the brides' documents and product photos
   - `royal-brides-backups` – database backups
4. R2 → **Manage API tokens** → Create → permission **Object Read & Write**, limited to the two buckets.
   Save: `Access Key ID`, `Secret Access Key`, and the **Account ID** (shown at the side of the page).
5. **Turnstile** → Add widget: name `royal-brides`, Hostnames: `xn--9dbaqbdbn9ge.xn--4dbrk0ce` and also the temporary Render address (step 4), Mode: **Managed**.
   Save: `Site Key` and `Secret Key`.

## 3. Resend – emails [You, with DNS access]
1. https://resend.com → Sign up.
2. **Domains → Add domain** → `royalbrides.co.il` (emails are sent from a Latin address – less spam).
3. Resend will show 3–4 DNS records (TXT for SPF/DKIM, MX for bounces). Add them wherever the DNS of `royalbrides.co.il` is managed:
   - If the domain is connected to Wix through **Wix nameservers** – add them in Wix → Domains → DNS Records.
   - Otherwise – at Internic.
   These records do **not** affect the existing site.
4. Also add DMARC: a TXT record named `_dmarc` with the value `v=DMARC1; p=none; rua=mailto:bracha@bjs.co.il`.
5. After verification (green ✓) → **API Keys** → Create (Sending access). This is the `RESEND_API_KEY`.

## 4. Render – the site itself [You, Claude can assist]
1. https://dashboard.render.com → **New → Blueprint** → connect GitHub and choose `orishu10/royal-brides`, branch `main`.
   (Before that, the `ccr-2724badf-d92q40` branch must be merged into `main` – you can ask me for a Pull Request.)
2. Render will read `render.yaml` and ask you to fill in the secret variables:

| Variable | Value |
|---|---|
| `DATABASE_URL` | from step 1 |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | from step 2 |
| `R2_BUCKET` | `royal-brides-files` |
| `RESEND_API_KEY` | from step 3 |
| `CRON_SECRET` | a long random string (for example from https://1password.com/password-generator, 40 characters) |
| `MAINTAINER_EMAIL` | your email (alerts about faults) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | from step 2 |

   `SESSION_SECRET` is generated automatically. `APP_URL`, `ADMIN_NOTIFY_EMAIL`, `EMAIL_FROM` and `CONTACT_EMAIL` are already set in the file. (`CONTACT_EMAIL` is the contact address shown in every email – the emails do not accept replies.)
3. **Apply**. The first deploy creates the tables and adds the 15 products. At the end you get a temporary address, `https://royal-brides-xxxx.onrender.com`.
4. Check: `https://<the temporary address>/api/health` should return `{"ok":true}`.
5. **Temporarily**, until the domain is connected: change `APP_URL` to the temporary address (so that links in emails work during testing). After step 7 – change it back.

## 5. Creating admin users [You, through Render]
Render → the service → **Shell**, and run (strong passwords, 10+ characters):
```bash
npm run admin:create -- bracha@bjs.co.il manager "ברכה" "<password for Bracha>"
npm run admin:create -- <your email> maintainer "<your name>" "<password>"
```
The same command also resets a forgotten password, and logs that user out everywhere. (The name in quotes is what the portal displays; "ברכה" is Bracha in Hebrew.)

## 6. GitHub – daily jobs and backup [You]
`github.com/orishu10/royal-brides` → Settings → **Secrets and variables → Actions**:
- **Variables**: `APP_URL` = the site's address (temporary or final).
- **Secrets**:
  - `CRON_SECRET` – the same value as in Render
  - `PROD_DATABASE_URL` – from step 1
  - `BACKUP_PASSPHRASE` – a long password for encrypting the backups. **Keep it somewhere safe** – without it, restoring is impossible.
  - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` – from step 2
  - `R2_BACKUP_BUCKET` = `royal-brides-backups`

Check: Actions → **Nightly DB backup** → Run workflow → it should finish green, with a new file in the backups bucket.

## 7. Acceptance test – before connecting the domain [You + Bracha, Claude can help]
On the temporary address, with a real email of yours as a test bride:
- [ ] Eligibility form → thank-you window → email to the bride + email to Bracha (not in spam? check both Gmail and Outlook)
- [ ] Bracha logs in, sees the bride, opens documents, approves with an amount → approval email
- [ ] Bride logs in with a code → order → thank-you window → 2 emails
- [ ] Scheduling a pickup → email; closing the file → archive
- [ ] Bracha uploads product photos and updates prices/categories/sizes
- [ ] Deleting the test bride: Render Shell → `npm run bride:delete -- <the email> --confirm` (also removes her documents from R2)

## 8. Connecting the domains – the actual switch [You, with DNS access at Internic]
1. Render → the service → Settings → **Custom Domains** → add:
   `xn--9dbaqbdbn9ge.xn--4dbrk0ce` (= כלותמלכות.ישראל, the Hebrew domain), `www.xn--9dbaqbdbn9ge.xn--4dbrk0ce`, `royalbrides.co.il`, `www.royalbrides.co.il`.
2. Render will show a DNS record for each one (A for the main domain, CNAME for www). Enter them at Internic.
   ⚠️ Changing the DNS of `royalbrides.co.il` **disconnects the Wix site**. Do this only after step 7.
3. Render issues SSL automatically (up to an hour). `royalbrides.co.il` redirects automatically to the Hebrew address.
4. Change `APP_URL` in Render back to `https://xn--9dbaqbdbn9ge.xn--4dbrk0ce`, and do the same in GitHub Variables.
5. In Turnstile, make sure the final domain is in the Hostnames list.

## 9. Monitoring and after go-live [You]
- https://uptimerobot.com (free) → New monitor → HTTP(s) → `https://xn--9dbaqbdbn9ge.xn--4dbrk0ce/api/health`, every 5 minutes, alert by email.
- Server faults are sent automatically to `MAINTAINER_EMAIL`. Full logs: Render → Logs.
- Keep the Wix subscription for two weeks (as a backup), export whatever is needed from there, and then cancel.
- **The privacy policy** (`/privacy`) is a draft – the parts in square brackets must be completed, and a lawyer must review it before go-live.

---

## Restoring a backup (for an emergency)
1. R2 → `royal-brides-backups/db/` → download the file you want (`royalbrides-<date>.sql.gz.gpg`).
2. On a computer with `gpg` and `psql`:
```bash
gpg --batch --passphrase "<BACKUP_PASSPHRASE>" -d royalbrides-<date>.sql.gz.gpg | gunzip > backup.sql
psql "<DATABASE_URL of a new, empty database>" -f backup.sql
```
3. It is best to restore to a new branch in Neon, check it, and only then replace `DATABASE_URL` in Render.
The documents themselves are in R2 (stored and replicated by Cloudflare) and are not included in the nightly backup.

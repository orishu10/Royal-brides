# Security and privacy

What we protect, how, and what is still missing. How the product works is in [PRODUCT.md](PRODUCT.md).

> **This repository is public.** Never commit secrets, real personal data, or the details of an unfixed vulnerability. Report a vulnerability privately to the maintainer, not in a GitHub issue.

## What we protect

| Data | Sensitivity | Where |
|---|---|---|
| Documents: IDs, death certificates, letters | Highest | Cloudflare R2, private bucket |
| Personal details: ID number, parents' names, community, address, phone | High | Postgres (Neon) |
| Admin password hashes, file history, orders | High | Postgres (Neon) |
| Emails sent (name, budget, rejection reason, pickup) | Medium | Resend |
| Database backups | High | R2 backup bucket, encrypted |
| Product photos | Public | R2, served by the site |

Much of this is likely to count as specially sensitive information under Israel's Privacy Protection Law (Amendment 13). Confirm the exact duties with a lawyer.

## Who can see what

| | Visitor | Bride (approved) | Manager / maintainer |
|---|---|---|---|
| Home, privacy policy, product photos | ✓ | ✓ | ✓ |
| Application form | with the access code | with the access code | with the access code |
| Catalog, own order and pickup | | ✓ | |
| Documents, including her own | | | ✓ (each view logged) |
| All bride files, products | | | ✓ |

`manager` and `maintainer` have the same permissions. The role only affects notifications and the label shown.

## Protections in place

**Login and sessions**
- Admin passwords are hashed with scrypt and a random salt, and must be at least 10 characters.
- Brides log in with email and ID number. This is a deliberate trade-off: an ID number is a weak secret that relatives or institutions may know. So login works only for approved files, attempts are limited, and a bride never sees documents or her personal details.
- Sessions are signed cookies (HMAC-SHA256), `httpOnly`, `secure` and `sameSite=lax`. They last 7 days for admins, 30 for brides and 12 hours for the form's access code. A cookie is valid only for the purpose it was issued for.
- Login sessions are stored in the database. Logging out ends the session, and resetting an admin's password ends all of theirs.
- Each page and action checks the session itself. The redirect in `src/proxy.ts` is only a convenience and is not a security check.

**Forms and abuse**
- Attempts are limited for login (per address and per email), the access code and applications.
- Cloudflare Turnstile and a hidden trap field guard against bots. If Cloudflare cannot be reached, forms still work, by choice.
- All input is checked on the server. Budget, stock and "one order per file" are enforced in a database transaction.

**Files**
- The real type is detected from the file's content, and only images and PDF are accepted, up to 10 MB.
- Files get random names and no public address. They are served only through a route that checks for an admin and forbids caching.

**Site**
- Security headers: HSTS, no framing, `nosniff`, a referrer policy and a permissions policy.
- Search engines may index only the home page and the privacy policy.
- User text in emails is escaped. Database queries use parameters.
- Settings are validated at startup, so a wrong value stops the deploy.

**Records and recovery**
- The `events` table records decisions, emails, document views and downloads, and bride logins, with who and when.
- The database is backed up every night, encrypted with AES-256, and kept for 30 days. Restore steps are in [DEPLOY.md](../DEPLOY.md).
- Server errors are emailed to the maintainer, at most one email per 15 minutes.

## Secrets

Production secrets live only in Render's environment settings and in GitHub Actions secrets. `.env*` files are ignored by git, except `.env.example`, which must hold no real values.

If a secret may have leaked, replace it at its provider, update Render and GitHub, and redeploy. Changing `SESSION_SECRET` logs everyone out.

`BACKUP_PASSPHRASE` must also be stored somewhere safe outside GitHub: without it the backups cannot be opened.

## Rules for changes

1. **Tests never touch production.** Use the [`verify`](../.claude/skills/verify/SKILL.md) skill or a local database. Never put production credentials in a development `.env.local`: the site would send real emails.
2. Start every admin page, action and route with `requireAdmin()` (or `getAdmin()` and a 401), and every bride one with `requireBride()`.
3. Take the bride's identity from the session, never from the request.
4. Change a file's status only through `src/lib/bride-workflow.ts`, so it is checked and recorded.
5. Never put personal data in URLs, file names or logs.
6. Get the visitor's address only from `clientIp()` in `src/lib/client-ip.ts`.
7. Use only invented people in tests and screenshots.
8. When the privacy policy text changes, update `PRIVACY_POLICY_VERSION` in `src/lib/application.ts`. Each bride's consent is stored with the version.

## Before real brides apply

- [ ] **Decide how long data is kept**, with legal advice. This is undecided: PLAN.md says forever, and the privacy policy leaves it blank. Nothing is deleted automatically today.
- [ ] **Finish the privacy policy** and have a lawyer review it. The organization's details and the retention period are missing.
- [ ] **Agree how deletion requests are handled.** `npm run bride:delete` removes a bride's documents and database rows. Never delete her with SQL, which leaves the documents behind. Backups keep a copy of the database for up to 30 days.
- [ ] **Decide on document backups.** The nightly backup covers the database only.
- [ ] **Try a restore** of a production backup into a new database.
- [ ] **Confirm the old Wix site is closed**, including its collection, bride pages and uploaded files (see PLAN.md, section 0).
- [ ] **Write down who handles an incident**, and check the legal duty to report one.
- [ ] **Decide whether this repository should be private.** It describes the infrastructure, and includes the form's default access code.

## Known gaps

| Gap | Improvement |
|---|---|
| Admins log in with a password only | Add a second factor |
| Admin logins, failed logins, opening a bride's file and product changes are not recorded | Add events for them |
| No Content-Security-Policy | Add one that allows Turnstile |
| Attempt limits are kept in memory: they reset on restart and assume a single server | Move them to the database if the site grows |
| An unfinished application, including the ID number, stays in the browser after leaving | Clear it after a time, or offer "clear the form" |
| The site and the backup job use one R2 key for both buckets ([DEPLOY.md](../DEPLOY.md), step 2) | Use a separate key for backups |

## If something goes wrong

1. **Contain it.** Replace the affected secrets. To log everyone out, change `SESSION_SECRET`. To take the site offline, suspend the service in Render.
2. **Keep the evidence.** Save the Render logs and a copy of the `events` table before changing data.
3. **Work out who is affected.** `events` shows document views and actions, within the limits listed above.
4. **Get legal advice quickly** about reporting to the Privacy Protection Authority and to the brides.
5. **Fix it, run `verify`, and write down** what happened and what changed.

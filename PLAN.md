# Royal Brides – plan for moving from Wix to an independent system

> A planning document. No change was made to the existing site – read only.

---

## 0. ⚠️ Urgent security findings on the existing site (fix in Wix now)

1. **The brides' pages are open to the whole world.** Every `/submissions/<name>` page opens **without logging in** and shows name, ID number, parents' names, phone, address and documents.
2. **These pages appear in the public sitemap** (`dynamic-submissions_..._sitemap.xml`, currently 17 brides), so Google can index them.
3. **The "approve application" / "reject application" buttons are shown to anonymous visitors too** on the bride's page.
4. **Verified:** the permissions of the `Submissions` collection are `read / insert / update / remove = ANYONE`. So any visitor, without logging in, can technically read brides, change their status or delete them. (Checked from the collection's settings only; I did not try to change anything.)
5. **The documents themselves** (IDs, death certificates) are stored at public addresses such as `royalbrides.co.il/_files/ugd/....pdf` – anyone with the link can open them.

**What to do in Wix immediately:** CMS → Submissions → Permissions → read/update/delete for Admin only (add – for any visitor, that is the form). The bride's Dynamic Page → Members only (manager role). SEO → remove the page from the sitemap and mark it noindex.

---

## 1. What I learned about the existing system

### Technology
- Wix Studio + Velo (custom code: `isWixCodeOnSite=true`), Wix Stores (products/cart/checkout), Members Area, Wix CMS.
- Domain: `www.royalbrides.co.il`.

### Page map
| Path | Role | Access |
|---|---|---|
| `/` | Landing page + "eligibility check" button + "log in" | Public |
| `/copy-of-form` ("eligibility check form") | The questionnaire | Password protected (06130) |
| `/submissions/{name}` ("Kallah Page") | Bride's page: tabs for personal details / contact details / documents / application status + approve/reject + next/previous | **Public (bug)** |
| `/managers` ("managers' portal") | The manager's list of brides | 403 for anonymous visitors |
| `/category/כל-המוצרים` (all products), `/product-page` | Shop | Members only |
| `/cart-page`, `/checkout`, `/thank-you-page` | Cart and thank-you | |
| `/my-orders`, `/profile`, `/account-settings` | Wix personal area | Members |
| `/book-online`, `/inquiry-services-page`, `/booking-*` | Template leftovers, unused | – |
| 4 popups | Including "Success Popup" and "Custom Login" | |

### Data model (the `Submissions` collection in Wix)
| Wix field | Meaning | Type |
|---|---|---|
| `title_fld` | First name | text |
| `text` | Last name | text |
| `number` | ID number | number ⚠️ (loses leading zeros – ours will be text) |
| `text1` / `text2` | Father's name / mother's name | text |
| `text3` | Sector / community | text |
| `newField2` | Wedding date | date |
| `email`, `number1`, `newField` | Email, mobile, address | |
| `image_fld`, `image` | Bride's ID + appendix | image |
| `image2`, `newField1` | Parent's ID + appendix | image |
| `document` | Death certificate | document |
| `document1` | Wedding invitation | document |
| `document2` | Recommendation letter | document |
| `documents` | Additional documents | array |
| `approvalStatus` | In review / approved / rejected | text |
| `rejectionReason` | Rejection reason | text |
| `couponCode`, `couponAmount`, `couponExpiration` | Coupon, amount, expiry | |

The collection has no fields for pickup date / archive / order – these parts were probably never built in Wix.

### The eligibility form (`/copy-of-form`, password 06130)
There is no separate eligibility questionnaire – **"the questionnaire" is one form** on one page:
- Opening text: "Dear bride, please fill in the whole form... a form that is not filled in as required and/or without all the required documents will not be passed on for the committee's approval. All details... must be those of the applying bride only."
- **Personal details (all required):** first name, last name, ID number, mobile, father's name, mother's name, sector/community, email, address, wedding date.
- **Sector/community (list):** Sephardi, Lithuanian, General Hasidic, Gur, Slonim, Belz, Vizhnitz, Other.
- **Documents (7, all required):** bride's ID, bride's ID appendix, parent's ID, parent's ID appendix, death certificate, recommendation letter, wedding invitation. "If one of the documents cannot be provided, please attach a letter of explanation in its place."
- A "send" button.

### Managers' portal (`/managers`; Bracha is a CONTRIBUTOR in Wix)
A "brides" table with columns: date · bride's ID (image) · first name · last name · mobile · email · wedding date · **status (dropdown: in review/approved/rejected) + a save button in every row**. 10 per page, with paging. Clicking a row opens the bride's page (tabs: personal details / contact details / documents / application status with approve/reject).

### Shop (Wix Stores)
Categories: clothing · kitchenware · bedding and towels · electrical appliances. 15 products, for example: pot set ₪160, stainless steel kettle ₪50, glass kettle ₪50, Shabbat hot plate ₪80, Shabbat urn 6 L ₪140, Shabbat timer ₪20, hand blender ₪50, pop-up toaster ₪100, pancake maker ₪200, cordless steam iron ₪200, steam iron ₪200, bedding set ₪500, blanket ₪0, 4+4 towel set ₪400, tights ₪10.

### Velo code (read through the public source maps)
- **There is almost no custom code.** Only the managers' portal has a file (`public/pages/dijcl.js`), which calls `backend/formSubmissionsModule.getAllSubmissions()` and fills a table. It looks like a leftover experiment, because the table is actually connected to a dataset. The form's code file is empty. No page imports Wix APIs.
- **Conclusion:** the logic (emails, coupon, etc.) sits, if anywhere, in **Wix Automations** in the dashboard, not in code. That cannot be seen from outside. All that remains is to get screenshots of Automations and Triggered Emails (also possible from the mobile app, under Automations).
- **Effect on the plan:** there is no complicated logic to "move". We build the flow from scratch, by the process you defined, which actually makes things simpler.

---

## 2. Principles for the new solution
1. **One app, one repo, one language** (TypeScript end to end).
2. **As few external services as possible**, all in a free tier that does not "fall asleep" or delete data.
3. **Privacy before everything** – IDs and death certificates are "specially sensitive information" under the Privacy Protection Law (Amendment 13). Private files, access for the manager only, an action log.
4. **One state machine** for the bride's file – every status change goes through one function that also sends an email and writes a log. Easy to debug, easy to add a step.
5. **No "coupon" and no payment shop** – in practice there is no payment. The bride has a **budget** (amount + expiry), and the cart simply does not let her exceed it. Much simpler than Wix Stores + coupons.

---

## 3. The recommended stack

| Layer | Choice | Why | Cost |
|---|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript** | Front end + back end in the same code, Server Actions instead of a hand-written API, full RTL support | 0 |
| UI | Tailwind CSS, design based on the original Wix site, improved: palette #F6F3EF · #D9CFB1 · #A18868 · #FFFFFF (+ dark shades for readable text), Assistant font, `dir="rtl"`. All colors in one place: `src/app/globals.css` | Fast to build, easy to change | 0 |
| DB | **Postgres on Neon** + **Drizzle ORM** | Standard Postgres (no vendor lock-in), schema in code, migrations | 0 (Free: 0.5GB – enough for thousands of brides) |
| Files | **Cloudflare R2** (private bucket, Signed URLs) | 10GB free, no download cost | 0 |
| Emails | **Resend** + React Email (templates in Hebrew) | 3,000 emails/month free, domain verification (SPF/DKIM) | 0 |
| Authentication | Manager: email+password (argon2) + session cookie. Bride: **one-time code by email (OTP)** | No passwords for brides, no heavy auth library | 0 |
| Hosting | **Render – Web Service, Starter** (existing account) | An ordinary Node server that is always on (no "falling asleep"), automatic deploy on every push, HTTPS for the domain, Cron Jobs, simple logs. No Edge limits (argon2, uploads) | ~$7/month |
| Monitoring | Render logs + automatic alert email on every server error + UptimeRobot (Free) on `/api/health` | No extra service to maintain | 0 |
| Tests | Vitest (logic) + Playwright (full flow) + GitHub Actions | | 0 |
| Backup | Nightly GitHub Action: `pg_dump` → R2 | In addition to Neon's own restore | 0 |

**Total: about $7 a month (~₪25)** – Render only. Everything else is in free tiers. (Vercel Hobby may not be used commercially, and Vercel Pro costs $20.)

Hosting alternatives considered:
| Alternative | Cost | Why not chosen |
|---|---|---|
| Render Free | $0 | Falls asleep after 15 minutes without traffic and takes about a minute to wake – a bad experience for the bride and for Bracha |
| Cloudflare Workers (OpenNext) | $0 | Possible and cheap, but runs on the Edge: CPU/memory limits, some Node libraries do not work, harder debugging |
| Railway Hobby | ~$5+ by usage | Similar to Render, but usage-based billing is less predictable and there is no existing account |
| VPS (Hetzner) + Coolify | ~€5 | The cheapest with full control, but needs server maintenance |
| Vercel Pro | $20 | 3 times the price with no real advantage for a site this size |

The code is standard Next.js, so it can move between providers without a rewrite.


---

## 4. Data model

```
admins          id, email, password_hash, name, role('manager' | 'maintainer'), created_at
                ← manager = Bracha (receives notifications). maintainer = full access for testing and maintenance, no notifications

brides          id, first_name, last_name, id_number(text), father_name, mother_name,
                community, wedding_date, email, phone, address,
                eligibility_answers (jsonb)        ← questionnaire answers, flexible for changes
                status (enum, see below),
                budget_amount, budget_expires_at,
                rejection_reason,
                pickup_at, pickup_address,
                created_at, updated_at, archived_at

documents       id, bride_id, kind(enum), r2_key, file_name, mime, size, uploaded_at
                kind: bride_id | bride_id_appendix | parent_id | parent_id_appendix |
                      death_certificate | wedding_invitation | recommendation_letter | other

products        id, name, description, price, image_key, category, sort, active, sizes[], colors[]   ← no stock

orders          id, bride_id, total, notes, submitted_at
order_items     id, order_id, product_id, name_snapshot, size, color, unit_price, qty

events          id, bride_id, actor(admin_id | 'bride' | 'system'), type, payload(jsonb), created_at
                ← a log of every action and email. The "history" screen in the bride's file. This is the main debugging tool.

settings        key, value   (form access code, manager's notification email = bracha@bjs.co.il)
otp_codes       email, code_hash, expires_at, attempts
```

### The state machine of a bride's file
```
submitted ──approve(amount, expiry)──► approved ──submitOrder──► ordered ──schedulePickup(datetime, address)──► pickup_scheduled ──close──► archived
    │
    └──reject(reason)──► rejected ──close──► archived
```
One file, `lib/bride-workflow.ts`: each function checks that the transition is legal, updates the DB in a transaction, writes an `event`, and sends the matching email. Adding a step in future = one more transition in this file.

---

## 5. Pages and screens

### Public – a new bride
| Path | Content |
|---|---|
| `/` | Landing page (same design: crown, silk and pearls, gold) + "eligibility check" + "bride login" |
| `/apply` | Access code gate (06130, can be changed in settings) |
| `/apply` – step 1 | Personal details as in the existing form (10 fields + the list of communities), with validation of the Israeli ID number (check digit), mobile, and a future wedding date |
| `/apply` – step 2 | Upload of the 7 documents (photo/PDF, up to 10MB, direct upload to R2, progress display, photo from the phone). An alternative "letter of explanation" field for each document |
| End | Popup "Thank you for completing the questionnaire..." → email to the bride + email to Bracha |

A draft is saved in the browser between steps, so that a bride does not lose everything if the page closes.

### An approved bride
| Path | Content |
|---|---|
| `/login` | One login screen for everyone: bride – email + the ID number she entered in the form (only after approval); manager – email + password |
| `/shop` | Product catalog; at the top a bar "You have ₪X left until DD/MM". Blocked if the status is not `approved` or the budget has expired |
| `/shop/cart` | Cart; cannot exceed the budget; **"send order"** button → popup "Thank you for your purchase..." → email to the bride + email to Bracha |
| `/me` | File status, the order, and the pickup time |

### Manager (Bracha)
| Path | Content |
|---|---|
| `/admin/login` | Email + password |
| `/admin` | List of brides with tabs by status: new · approved · ordered · for pickup · rejected · archive. Search by name/ID number/phone. A "new" counter |
| `/admin/brides/[id]` | Bride's file: personal details · contact details · documents (view in the page + download, through a 5-minute Signed URL) · questionnaire · order · history |
| ↳ Actions by status | **Approve** (window: Bracha enters an amount + expiry date for each bride) · **Reject** (a reason, included in the email) · **Schedule pickup** (calendar + time + pickup address, set each time) · **Close the file to the archive** |
| `/admin/products` | Add/edit/hide products and photos; for clothing – a list of sizes and colors. No stock management |
| `/admin/settings` | Form access code, notification email, email texts |

Next/previous inside a file, as today.

---

## 6. Emails

| # | Event | Recipient | Content |
|---|---|---|---|
| 1 | Questionnaire sent | Bride | Confirmation of receipt, "we will get back to you" |
| 2 | Questionnaire sent | Bracha | New bride + link to the file |
| 3 | Approval | Bride | Congratulations, the allocated amount, expiry, link to the shop login |
| 4 | Rejection | Bride | A polite message + reason (if entered) |
| 5 | Order sent | Bride | Order details |
| 6 | Order sent | Bracha | New order + link |
| 7 | Pickup scheduled | Bride | Date and time, address, "please arrange your arrival a day before" |
| 8 | The day before pickup | Bride | Automatic reminder (daily GitHub Actions) |

All emails: one template in the brand's design, RTL, sent from `noreply@royalbrides.co.il` with reply-to `bracha@bjs.co.il`. Manager notifications go to `bracha@bjs.co.il`. Every send is recorded in `events` (including failures), and can be "sent again" from the file.

---

## 7. Security and privacy
- Private bucket; every file is reachable only through a short-lived Signed URL created on the server after checking the manager's permission.
- File type and size are checked on the server. Random file names (no bride's name in the URL).
- `noindex` for the whole site except the home page. No sitemap of brides.
- Rate limiting on the form, login and OTP. Honeypot / Cloudflare Turnstile (free) against spam.
- Manager's password in argon2, cookie `httpOnly`+`secure`+`sameSite`.
- Action log (`events`): who approved/rejected/viewed documents and when.
- Retention policy: **files and documents are kept permanently** (the organization's decision). Therefore: access to archived documents for the manager only, every view logged, and an encrypted backup.
- Encrypted nightly backup.

---

## 8. Code structure

```
royal-brides/
├─ app/
│  ├─ (public)/page.tsx            home page
│  ├─ (public)/apply/              multi-step questionnaire
│  ├─ (bride)/login, shop, me/
│  ├─ admin/                        manager's portal
│  └─ api/upload-url, cron/         a few endpoints
├─ lib/
│  ├─ db/schema.ts                  Drizzle schema (single source of truth)
│  ├─ db/index.ts
│  ├─ bride-workflow.ts             state machine + emails + log
│  ├─ auth.ts                       manager session + bride OTP
│  ├─ storage.ts                    R2 (upload/download signed URLs)
│  ├─ email/ (send.ts + templates/) React Email templates
│  ├─ validation.ts                 Zod schemas shared by the form and the server
│  └─ eligibility-questions.ts      questionnaire definition
├─ components/                       UI components
├─ drizzle/                          migrations
├─ scripts/import-from-wix.ts        one-time import
├─ tests/ (unit + e2e)
└─ .github/workflows/ (ci.yml, backup.yml)
```

Rule of thumb: all business logic is in `lib/`; pages only display and call it. One Zod schema for the form and the server.

---

## 9. Work stages

| Stage | Content | Estimate |
|---|---|---|
| 0 | ✅ Research done (form, portal, products, code). Remaining: email wording from Automations | – |
| 1 | ✅ Skeleton: Next.js 16, Tailwind RTL, Drizzle+Postgres, tests, CI, `render.yaml`. (The actual deploy waits for Render/Neon accounts) | – |
| 2 | ✅ Eligibility form end to end: access code, details + 7 documents, real file type check, thank-you popup, 2 emails, log | – |
| 3 | ✅ Manager's portal: login, list by status + search, bride's file, document view/download (secured + logged), approval with amount and expiry / rejection with reason + emails, history | – |
| 4 | ✅ Shop: product management (photo, sizes/colors, hiding), the 15 Wix products load automatically, bride login with a one-time code, catalog + cart with a budget, sending an order + popup + 2 emails, the order in the bride's file | – |
| 5 | ✅ Pickup + archive: date+time+address (the last address is remembered), email to the bride, automatic reminder the day before (daily GitHub Actions, free), closing a file to the archive | – |
| 6 | ✅ Hardening: Turnstile + honeypot against spam, consent to the privacy policy (stored in the log), security headers, email alert on server errors (instead of Sentry), /api/health for monitoring, encrypted nightly backup to R2 (restore tested), full browser test in CI | – |
| 7 | ✅ Migration: the 15 products load automatically. The 17 records in Wix are test data, so no brides are imported (if it turns out there are real brides – import from CSV) | – |
| 8 | 📋 Go-live: full guide in [DEPLOY.md](DEPLOY.md). Waiting for accounts (Neon, Cloudflare, Resend, Render) and DNS access. The automatic redirect from royalbrides.co.il is already in the code | 0.5 day |

**Total: about 10–11 working days.**

### Go-live checklist
- [ ] DNS at the registrar (Internic): records for Render for `כלותמלכות.ישראל` + redirect from `royalbrides.co.il`; SPF, DKIM, DMARC for Resend on `royalbrides.co.il`
- [ ] Environment variables in Render: `DATABASE_URL`, `R2_*`, `RESEND_API_KEY`, `SESSION_SECRET`, `SENTRY_DSN`, `TURNSTILE_*`
- [ ] A manager user for Bracha + a maintainer user for you, with strong passwords
- [ ] Full flow test in production with a test bride, then deleting her
- [ ] Email test in Gmail/Outlook (not in spam)
- [ ] First backup has run and a restore was tested
- [ ] Uptime monitor + Sentry alert by email
- [ ] Privacy policy page
- [ ] Cancel the Wix subscription only after two stable weeks and a final export

---

## 10. Decisions made
- **Budget:** Bracha sets an amount and expiry for each bride separately.
- **Products:** no quantity limit. Clothing has sizes and colors.
- **Pickup:** date + time + address, set each time.
- **Archive:** kept permanently.
- **Manager's email:** `bracha@bjs.co.il`.
- **Domain:** `כלותמלכות.ישראל` (punycode: `xn--9dbaqbdbn9ge.xn--4dbrk0ce`).

- **Admins:** Bracha (manager) + a maintainer user for testing and maintenance.
- **Login:** one "log in" button for everyone. Bride – email + ID number (the organization's decision; an ID number is a weak password, therefore: limited attempts per device and per email, Turnstile, approved files only, and the bride has no access to documents).
- **Both domains are ours**, registered at Internic. The site is at `כלותמלכות.ישראל`, emails are sent from `royalbrides.co.il`, and the old address redirects to the new one.
- **The organization is not a registered non-profit** ← hosting on Render Starter.

- **Design:** based on the original Wix site (the original palette), improved. Home page: "register" + "log in". The application form has 2 steps and returns to the home page by itself at the end. The approval email to the bride does not accept replies.

## 11. Still open
1. Email wording (if there is none in Wix – I will write it and you will approve).

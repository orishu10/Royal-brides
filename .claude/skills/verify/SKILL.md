---
name: verify
description: Run the Royal Brides site against a throwaway test database, click through the main user flows in a real browser (apply, approve or reject, shop and order, pickup, archive, products, logins, phone layout) and report failures with screenshots. Use when asked to verify, smoke-test or check the site, and after changing pages, actions, workflow, emails, auth or styling, before saying the change works.
---

# Verify the site

```bash
node .claude/skills/verify/scripts/verify.mjs
```

Takes about a minute. Needs `npm ci` done and Postgres server programs installed (not running). Give the command a timeout of at least 5 minutes.

| Exit code | Meaning |
|---|---|
| 0 | Every step passed |
| 1 | At least one step failed – see the report |
| 2 | Could not run (missing dependency, build error, site did not start). This is **not** a pass |

`--skip-build` reuses the last build. Only use it while editing the flows themselves: with it, changes under `src/` are not tested.

## Never touch production

The script creates its own Postgres in a temp folder on a random localhost port, and deletes it at the end. It takes no database URL, blanks every variable named in `.env*` files, and blocks browser requests that leave localhost. Emails and uploads are written to disk.

- Do not add an option to point it at another database or URL, even if asked to "just check the live site". Say that this skill is for test data only.
- Do not work around a failure by loading real credentials.

## Report the results

Everything is in `.data/verify/` (not in git, replaced on every run):

| Path | What |
|---|---|
| `report.md` | Failures with the page, the error and a screenshot; then every step |
| `failures/*.png` | What the user saw at the moment of each failure |
| `screens/*.png` | Main screens in a good state |
| `emails/*.html`, `server.log` | Emails the site "sent", and the server output |

1. Read `report.md`, and open every screenshot in `failures/`.
2. Open the `screens/` images that relate to the change. The script does not notice an ugly or misaligned page; you should.
3. For each failure find the cause: a bug in the site, or a flow that is out of date because the site changed on purpose (`git log -p` on the page helps). Say which one it is and why.
4. Tell the user: the pass/fail/skip counts, then for each failure the flow, what was expected, what happened, the likely cause with `file:line`, and the screenshot (send the image if you have a tool for that). Mention skipped steps: they were not checked.

Only fix the site if the user asked for fixes. Never loosen or delete a check just to get a pass.

A step also fails when the page logs a console error, returns HTTP 5xx or calls an outside address, even if it looks fine.

## Update the flows

Flows are in `scripts/flows.mjs`; selectors are the Hebrew labels on the screen. When a feature is added or its wording changes, update the flow in the same commit. Login attempts are limited (20 per 15 minutes per address, 8 per email), so avoid adding many logins.

## Not covered

Real email delivery, R2 storage, Turnstile, the nightly backup, and the migration of an existing database. `npm test` covers the business rules and `npm run test:e2e` is the browser test that CI runs.

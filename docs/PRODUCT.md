# Product

What Royal Brides (כלות מלכות) does, for whom, and the rules it follows. For the look see [DESIGN.md](DESIGN.md), for data protection [SECURITY.md](SECURITY.md).

**Status (December 2026):** deployed, with test data only. No real brides have applied yet.

## Purpose

The organization helps brides prepare for their wedding. A bride applies and attaches documents. If she is approved she gets a budget, chooses household items and clothing from a catalog, and collects them. **No money changes hands on the site**: prices only count against the budget.

It replaces a Wix site that exposed applicants' personal details publicly.

## Who uses it

| Who | What they do | How they log in |
|---|---|---|
| **Bride** | Applies, chooses products, sees her pickup details | Email + the ID number from her application, once approved |
| **Manager** (Bracha) | Decides every application, sets budgets and pickups, runs the catalog | Email + password |
| **Maintainer** | Technical upkeep. Same access as the manager, but gets server-error alerts instead of bride notifications | Email + password |

The site is in Hebrew, right to left, and speaks to brides in the feminine.

## The journey

```
submitted ──approve──► approved ──bride orders──► ordered ──schedule pickup──► pickup_scheduled ──close──► archive
    │                      └──────────────────────close (unused)──────────────────────────────────────────► archive
    └──reject──► rejected ──close──► archive
                    └──approve──► approved
```

1. **Apply.** The form is behind a short access code that the organization gives out. Step 1 is personal details, step 2 is seven documents and consent to the privacy policy.
2. **Decide.** Bracha alone decides, by reviewing the file. There are no automatic eligibility rules. Approval sets an amount and an expiry date (30 days is suggested). A rejection reason is optional and is included in the email.
3. **Order.** The bride logs in, fills a cart within her budget and sends it.
4. **Pickup.** Bracha sets a date, time and address, and can change them. The bride gets an email, plus a reminder the day before.
5. **Close.** The file moves to the archive.

## Rules

**Application**
- All ten fields and seven documents are required: the bride's ID and its appendix, a parent's ID and its appendix, a death certificate, a recommendation letter and the wedding invitation. If a document is unavailable, a letter of explanation goes in its place.
- Files are photos or PDF, up to 10 MB each. ID numbers are checked with the Israeli check digit, and phones must be Israeli mobiles.
- The wedding date can be from 60 days ago to three years ahead.
- Applying again opens a new, separate file.

**Decision**
- Only a submitted application can be rejected. A rejected one can still be approved.
- After approval the amount and expiry date cannot be changed on the site.

**Order**
- One order per file, final once sent. There is no edit or cancel.
- The total cannot exceed the budget, and the budget must not have expired. Unused budget is not carried over.
- Up to 20 units per cart line. Products with sizes or colors need a choice.
- Stock is optional per product (empty means unlimited), is shared by all sizes and colors, and goes down when an order is sent.
- An order keeps the names and prices from the moment it was sent.

**Closing**
- An `ordered` file cannot be closed until a pickup is scheduled.

## Emails

| When | To |
|---|---|
| Application received | Bride, manager |
| Approved / rejected | Bride |
| Order sent | Bride, manager |
| Pickup scheduled or changed | Bride |
| Day before pickup | Bride |

All are no-reply and show a contact address. Every email appears in the file's history, where it can be sent again. A failed email never blocks the action that caused it.

## The manager's portal

- **Brides:** lists by status, and a search across all of them by name, ID number, phone or email.
- **Bride file:** details, documents, order, the next step to take, and a full history.
- **Products:** add, edit, hide, photo, price, stock, sizes, colors and order of display. Products are hidden, not deleted.

## Not in the product

- Payment, delivery, or messages between bride and manager.
- Screens for changing the access code, creating admins or deleting a bride. The maintainer does these (see the [README](../README.md) and [DEPLOY.md](../DEPLOY.md)).

[PLAN.md](../PLAN.md) is the original plan. Where it differs from this file, this file describes what was built. For example, brides log in with an ID number rather than a one-time code, stock is tracked, and there is no `/me` or `/admin/settings` page.

## Open questions

1. **Retention:** how long files and documents are kept is undecided and needs legal advice.
2. **"Committee" wording:** the application form and the privacy policy mention a committee (ועדה), but Bracha decides alone. The text should match.
3. **Privacy policy:** still a draft. The organization's name and registration number, and the retention period, are missing.

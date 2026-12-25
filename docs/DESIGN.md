# Design

How the site looks and behaves, and the rules for keeping it consistent. What it does is in [PRODUCT.md](PRODUCT.md).

The source of truth is [`src/app/globals.css`](../src/app/globals.css). If this file disagrees with it, the CSS is right: update this file.

## Character

Calm, warm and dignified: silk, pearls and muted gold, carried over from the original Wix site. Many brides fill in the form on a phone, at an emotional time, so each screen has one clear next action and plain, kind wording.

The bride's screens are soft and decorated. The manager's portal uses the same colors but is plainer and denser, for daily work.

## Color

| Token | Value | Use |
|---|---|---|
| `cream` | `#f6f3ef` | Page background |
| `sand` | `#d9cfb1` | Soft fills: chips, table headers, secondary buttons |
| `line` | `#e4dccb` | Decorative borders |
| `field-line` | `#94866f` | Form field borders |
| `gold` | `#8a7253` | Primary buttons, large headings, accents |
| `gold-dark` | `#7a6446` | Links, small gold text, button hover |
| `ink` | `#3b3229` | Main text |
| `muted` | `#675a4b` | Secondary text |
| `sage` / `sage-ink` | `#e6eee6` / `#4f6351` | Success, category labels |

Errors use Tailwind's `red-700` text on `red-50`. Use the tokens (`bg-gold`, `text-muted`), not hex values.

**Contrast** (WCAG AA needs 4.5:1 for normal text, 3:1 for large text and field borders):

| Pair | Ratio | |
|---|---|---|
| ink on cream / on sand | 11.3 / 8.1 | Any text |
| muted on cream | 6.0 | Any text |
| gold-dark on cream | 5.1 | Any text |
| white on gold | 4.55 | Any text, with nothing to spare: do not lighten gold |
| gold on cream | 4.1 | Large text only |
| muted on sand | 4.3 | Large text only: use ink |
| gold-dark on sand | 3.6 | Large text only: use ink |

On photo backgrounds, small text is `ink`.

## Type

Assistant (variable, self-hosted), falling back to Arial. Headings use `font-display`: the same font in bold with slightly tighter letter spacing. Page titles are `text-3xl` (the shop's is `text-4xl`). Body text is 16px. Use `tabular-nums` for ID numbers, prices and quantities.

## Shape and building blocks

| Class or component | Use |
|---|---|
| `btn-primary` | The one main action on a screen |
| `btn-outline` | A secondary action beside it |
| `btn-soft` | Repeated or quiet actions, such as "add to cart" |
| `field` | Every input, select and textarea |
| `card` | White rounded box with a soft shadow, on bride screens |
| `rounded-xl bg-white p-5 shadow-sm` | Panels and tables in the portal |
| `ArchCard` | Framed card with a thin gold line: login, access code |
| `Modal` | Every dialog. Built on the native `<dialog>`: keeps focus inside, closes on Escape, returns focus |
| `Pearls` | Small pearl divider, also the placeholder for a product without a photo |
| `ProcessSteps` | Progress bar and "next step" in a bride's file |
| `HumanCheck` | The anti-spam widget. Empty when no key is set |

Buttons and chips are pills. "Arch" in class names is historical: those shapes are now rounded rectangles.

**Backgrounds:** `bg-photo-home` (silk and pearls) on the home page, `bg-photo-soft` behind forms and the privacy page. The shop and the portal are plain cream, so products and data stand out.

**Logos** (`public/brand/`): `logo-full.png` on the home page, `logo-rb.png` (monogram) everywhere else.

## Layout

- Design for the phone first. Pages must never scroll sideways: wide tables scroll inside their own box.
- Widths: about `max-w-sm` for login, `max-w-2xl` for forms and reading, `max-w-6xl` for the shop and portal.
- The product grid has 2 columns on phones, 3 on tablets and 4 on desktops.

## Right to left

- `<html lang="he" dir="rtl">` applies everywhere. Use logical classes (`ms-`, `me-`, `ps-`, `text-start`), not left and right.
- Set `dir="ltr"` on emails, phone numbers and codes. Use `<bdi>` for Latin text inside a Hebrew sentence.
- "Back" arrows point right (→) and "next" arrows point left (←).

## Behavior

- **Forms** keep what was typed after an error. Each error appears under its field, is linked to it with `aria-describedby`, and focus moves to the first one. Use `useFormAction`, because React's default form action clears the fields.
- **Buttons** say what is happening while they work ("שולחת...") and are disabled meanwhile.
- **A disabled product button** says why: over budget, out of stock, choose an option.
- **Actions that cannot be undone** or that send an email again ask for confirmation first.
- **Touch targets** are at least 44px high (`min-h-11`) for main actions.
- Keyboard focus must always be visible.

## Words

- Hebrew, addressing the bride in the feminine singular, warm and short. The portal also speaks in the feminine.
- Say what to do next, not only what went wrong.
- Dates are `DD/MM/YYYY` and times are Israel time. Prices are written like `₪520`. Use the helpers in `src/lib/format.ts`.

## Emails

Templates are in `src/lib/email/templates.ts`. Mail clients need inline styles and tables, so colors are repeated there: change them in both places. One layout for all: cream background, white card, at most one button, contact address in the footer.

## Known inconsistencies

- Emails and the ornament on the home page still use the original gold, `#a18868`. White on it is 3.4:1, enough only for large bold text such as the email button (19px bold).
- Portal status boxes use Tailwind's `green-50` instead of `sage`.
- Some portal controls are smaller than 44px: list tabs, "resend", and the cart's + and − buttons in the shop.

## Checking a change

Run the [`verify`](../.claude/skills/verify/SKILL.md) skill and look at `.data/verify/screens/`, including the phone screenshots.

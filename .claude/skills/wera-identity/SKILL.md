---
name: wera-identity
description: Wera's visual identity for the dashboard, landing page, admin app and extension panel. Covers the color tokens and where each may be used, type, shape, the few devices that make a screen look like Wera, and the rules for images. Use before picking a color, adding a section or component, restyling anything, or reviewing how a change looks.
---

# Wera's identity

Wera is a job search tool built on data people can check: postings straight from company career pages, the wages employers really offered (Department of Labor filings), and sponsorship history. It should look like a well-made instrument, not a startup template:
- calm paper and ink;
- one warm accent;
- numbers set in mono;
- real screens with real density.

The brand guide and voice guide live in `../wera-docs/brand/` (`README.md`, `voice-and-tone.md`, logo files). This skill is the working summary for code. When the two disagree, the brand guide wins; fix this file.

## Color

Tokens are in `src/index.css` as `--color-*`, used through Tailwind (`bg-surface`, `text-muted`, `border-border`). Light is the default theme. Dark is its own palette, chosen by the user, not an inversion of light.

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#F7F6F2` | `#0A0B0F` | The page |
| `surface` | `#FFFFFF` | `#12141A` | Cards, panels, the job view |
| `surface-2` | `#F1F0EB` | `#1A1D25` | Wells, table headers, hover |
| `border` | `#E5E3DC` | `#262A35` | Hairlines |
| `text` | `#1D1F24` | `#E8EAF0` | Body and headings |
| `muted` | `#5F6470` | `#8A90A2` | Secondary text |
| `faint` | `#656A76` | `#80869A` | Meta, captions, ages |
| `accent` | `#AA4220` (landing `#BC4C27`) | `#FF7A59` | See the rules below |
| `accent-2` | `#4559BC` | `#7C9CFF` | Information and second categories: industry badges, the Applied stage, the "scoring in progress" notice |
| `good` / `warn` / `bad` | `#15704C` / `#835A0E` / `#AD3349` | `#3DDC97` / `#F5C451` / `#FF5C7A` | Status only |

The landing page scopes slightly different light values under `.landing-colors` (the v0.9.0 colors the CEO approved). Don't merge the two sets.

Rules:
- **Accent is for three things:**
  - the one primary action in a view;
  - where you are (the active nav item, the selected tab);
  - links.
  Everything else is ink.
- **Count it.** Take a screenshot and count the separate things that are accent colored. If there are more than about four, something is borrowing the primary color. Usually it's a tip or a promo, or an icon tinted for decoration.
- **One accent button per view.** Tips, banners, promos and second actions get the secondary button: `border-border bg-surface` with ink text.
- **Status colors mean status.** Never use them for decoration or as chart series colors. Always pair them with a word or an icon.
- **No new hex values in components.** If a color is missing, add a token in `src/index.css`, in both themes.
- **Contrast.** `src/lib/contrast.test.ts` holds the app tokens to 4.5:1 for small text. Run it after any token change. The landing's scoped colors are outside that test, so check them with its helper.
- **One gradient moment per page.** On the landing that's the hero's "Skip the noise.". Don't add gradient text, gradient buttons or glows anywhere else.
- **Existing effects stay quiet.** The faint glow behind every page, the warm wash on the featured Top Pick card (`.surface-featured`) and Ask Wera's thinking shimmer are deliberate. Don't add more.

## Type

- **Fonts.** Geist Variable for text. Geist Mono Variable for:
  - numbers that are data: counts, scores, pay, ages in lists;
  - keyboard keys;
  - the `wera` wordmark.
  Both are self-hosted through `@fontsource-variable`.
- **Numerals.** The body sets `tabular-nums`, so columns of numbers line up.
- **Headings.** Semibold (600), sentence case, tight tracking at large sizes (about -0.02em). Write them as a person would say them.
- **Sizes in use:**
  - landing h1: 56px;
  - landing h2: 30 to 36px;
  - app page titles: `text-[28px] leading-tight font-semibold`;
  - app body: 14px (`text-sm`); landing body: 16 to 17px.
- **Uppercase is for tiny data labels inside dense panels** (PAY, SENIORITY in the job view's At a glance). Never put an uppercase label above a section heading.

## Shape and space

- **Radius.**
  - Cards: `rounded-card` (14px).
  - Buttons and inputs: `rounded-lg` (8px).
  - Chips: `rounded-full` (filters) or `rounded-md` (source badges).
- **Hairlines over boxes.** One container with dividers reads calmer than a grid of floating cards. Use `divide-border` and `border-border`.
- **Shadows.** Close to none: `shadow-xs` on primary buttons, a soft shadow on hover for clickable cards. No colored shadows, no glows.
- **Density.** The app is a working tool: 14px text and compact rows are right. The landing can breathe, but its sections should still show real content, not empty space.

## The devices that make it look like Wera

1. **Real numbers in mono.** For example: 8,392 companies, 656.2k open jobs, a $106K to $125K range, "1h ago". They're always live or dated. Never round them up into a claim.
2. **Ledger rows.** Hairline-separated rows with a logo, a title, a source badge (Greenhouse, Lever) and an age, like the landing's Jobs added today. Data is shown as data.
3. **The score ring.** A solid ring for a scored match, a dashed ring marked EST. for an estimate.
4. **The briefcase mark and the lowercase mono wordmark.** Don't recolor, stretch or add effects (brand guide).
5. **One warm accent on warm paper.** None of the competitors uses it (see the landing-benchmarks skill), so it is what people recognize.
6. **Honest copy.** For example: "What Wera won't do", "You always press submit", "Not stated in the posting". Saying what isn't known is part of the look.

## Images

- **Real product screens.** `scripts/landing-shots.mjs` makes them from the real components, with invented people and companies, into `public/landing/`. Run it again when a screen it shows changes.
- **Crop to the part that makes the point, at a size people can read.** A full screen shrunk until its text is texture says nothing.
- **Never use:**
  - stock photos or illustrations of people;
  - 3D blobs, robots, sparkles or magic wands for "AI";
  - drawn grey-bar mockups where a real screen would do;
  - walls of employer logos.
- **Never put real employers' names or real users' data in marketing images.** Live lists that come from the public API (Jobs added today) are real by design.

## Voice, in one paragraph

Plain, specific, honest, useful, warm but not cute. Use the real number. Say what happens next. The guide bans some words: unlock, supercharge, seamless, effortless, elevate, leverage, utilize, "powered by AI", "dream job". Don't write "not X, but Y" or three-part slogans. Don't put em dashes in sentences; a lone "—" for an empty table cell is fine. The full guide is `../wera-docs/brand/voice-and-tone.md`. `src/lib/voice.test.ts` checks the mechanical parts.

## Where things live

| What | Where |
|---|---|
| Tokens, effects, the scoped landing colors | `src/index.css` |
| Landing page and public pages | `src/landing/` |
| Product screenshots | `scripts/landing-shots.mjs`, writing to `public/landing/` |
| Contrast test | `src/lib/contrast.test.ts` |
| Voice and slop guard | `src/lib/voice.test.ts` |
| Brand guide, voice guide, logos | `../wera-docs/brand/` |
| Competitors' pages, measured | the `landing-benchmarks` skill |
| Review before shipping | the `slop-check` skill |

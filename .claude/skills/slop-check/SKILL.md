---
name: slop-check
description: Review a change to what people see in Wera (dashboard, landing page, admin app, extension panel) for the generated "AI template" look and for voice-guide breaks, with an automated guard, screenshots and a checklist. Use after changing any page, component, style or copy, and before opening the pull request.
---

# Slop check

"Slop" here means the look of a page assembled from defaults: cards of equal size, a tinted icon in every card, a label over every heading, gradient words, a promise in every line. People notice it in seconds and trust the product less. Run this before opening a PR that changes anything people see.

## 1. The automated guard

Run `npx vitest run src/lib/voice.test.ts src/lib/contrast.test.ts`.

`voice.test.ts` reads every component and fails on:
- **An em dash between words** in visible text. A lone `'—'` for an empty table cell is fine.
- **The words the voice guide bans:** unlock, supercharge, seamless, effortless, elevate, leverage, utilize, game changer, cutting-edge, "powered by AI", "dream job", and the rest of its list.
- **An icon in an accent-tinted tile**, the stock "feature card" ornament.
- **Gradient text** anywhere except the CSS that already has it.

When it fails, fix the copy or the markup. Only add an exception, with a comment saying why, for code that isn't shown to people.

`contrast.test.ts` holds the app tokens to 4.5:1. Run it after any color change.

## 2. Look at it

Take screenshots before and after the change:
- at 1440x900 and on a phone (Playwright's Pixel 7);
- in light (the default) and in dark.

Two ways to get realistic content:
- **The local stack in `e2e/README.md`** (API on wera_e2e, never the live database). Sign up a throwaway account and finish setup; the e2e smoke test shows how.
- **The mocked screens in `scripts/landing-shots.mjs`**, with invented people and companies.

Then go through the checklist with the images open. Reading the code is not enough.

## 3. The checklist

Each "yes" is something to fix.

**Layout**
- Is there a grid of same-size cards, each with a tinted icon? Prefer one container with hairline dividers, or a list.
- Is there a small uppercase label above a heading? Uppercase is only for tiny data labels in dense panels.
- Do neighboring sections share one layout (label, heading, paragraph, image on the right)? Vary them.
- Is everything centered? Long text reads better left-aligned.
- Are there blobs, glows, floating shapes or decorative gradients that don't mean anything?

**Color**
- Is more than one accent button visible at once? Is a tip, banner or promo using the accent? Make it secondary.
- Count the separate accent-colored things in the viewport. More than about four means the primary color has lost its meaning.
- Is a status color (good, warn, bad) used as decoration, or without a word or icon?

**Images**
- Is a screenshot shrunk until its text can't be read? Crop it instead.
- Is there a drawn grey-bar mockup where a real screen would do?
- Are there sparkles, robots or magic wands standing for "AI"?
- Is any real person's data or real employer's name in a marketing image?

**Copy** (the full guide is `../wera-docs/brand/voice-and-tone.md`)
- Is there an em dash in a sentence, a "not X, but Y", or a three-part slogan?
- Is there a heading nobody would say out loud?
- Is there a claim without a number, or a number that isn't live or dated?
- Does an error fail to say what happened and what to do next?
- Does a button say "Submit" or "Click here" instead of what it does?

**Data**
- Does a placeholder leak into a sentence? Examples: "— · 6d ago", "undefined", "NaN", "0 of 0", "$0".
- Do empty states say what will show up there and how to get it?

## 4. Approved surfaces

The landing page (`src/landing/`, the v0.9.0 design with its gradient "Skip the noise." and the footer) is approved by the CEO. Changing how it looks goes as a proposal:
- before and after screenshots (desktop and phone, light);
- a pull request left open;
- the owner decides.

These can ship without a proposal: bug fixes, accessibility fixes, and copy corrections that don't change the look.

In October a "polish" pass restyled sections the CEO had already approved, and it had to be reverted. Polish means cleanup, not redesign.

## 5. In the pull request

Put the before and after images in the PR description, or link a page that has them. List what the checklist caught and what changed. If something on the list was left on purpose, say why.

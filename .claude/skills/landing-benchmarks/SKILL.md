---
name: landing-benchmarks
description: What competing job search tools' landing pages do (Jobright, Simplify, Huntr, Careerflow, measured on Dec 11 2026), what Wera borrows and avoids, and how to measure them again. Use when changing Wera's landing page or other public pages, writing marketing copy, or asked how Wera's site compares with competitors'.
---

# Landing page benchmarks

Measured on 2026-12-11 at 1440x900 in light mode with `node scripts/benchmarks.mjs <out-dir>`. Teal (tealhq.com) and Welcome to the Jungle answered 403 to an automated browser, so they were skipped. Don't disguise the client to get past a refusal.

## The field

| | Jobright | Simplify | Huntr | Careerflow | Wera |
|---|---|---|---|---|---|
| Hero headline | "No More Solo Job Hunting / Do it with AI" | "Get hired 3x faster with your AI job search partner." | "Less Hassle, More Interviews" | "Land your dream job. Without the stress." | "Find the jobs that fit you. Skip the noise." |
| Display type | Titillium Web 600, 38px, then a much larger bold line | DM Serif Display, 84px, -0.01em | Lato 700, 50px, -1.5px | Onest 700, 64px, -0.04em | Geist 600, 56px, -0.025em |
| Body type | System sans | Circular Std | Lato | Rubik | Geist |
| Color | Black on lime (`#ECFFE0`) | Deep teal `#0B5868` on white | Violet `#6A4FEB` on near-white | Blue `#1570EF`, an orange sign-up button | Terracotta `#BC4C27` on paper `#F7F6F2` |
| Main button | Black pill, uppercase | Teal pill | 8px rectangle | 12px rectangle, uppercase | 8px rectangle |
| Hero visual | Animated grid of job cards | One readable resume card on a textured teal panel | Product video | None: centered text, avatars, a quote | The whole dashboard, shrunk |
| Proof | "3,000,000 users", Product Hunt #1, "Featured by OpenAI", Trustpilot 4.8 | "4.9/5, trusted by 2M+" under the button | "500,000+ job seekers", employer logo wall | "1.2 million", employer logos, testimonials | Live counts: companies, open jobs, DOL filings |
| Page height | 9,156px | 11,018px | 11,892px | 13,166px | 6,346px |

## What works: borrow the idea, not the look

1. **Show one thing at a size people can read.** Simplify's hero is a single resume card you can actually read. Huntr's board is big enough to read job titles. A full screen shrunk to 40% reads as texture.
2. **One strong contrast band.** Jobright and Simplify run their live job feed on a dark band. It breaks the page's rhythm and says "this is live".
3. **Proof next to the button.** Simplify puts one line under it: rating, then user count. Wera's honest version is live numbers. Never ratings or user counts Wera can't show.
4. **A product tour in tabs.** Huntr uses one frame for several features. Wera's hero already switches between Tailored match, Resume editor and Tracker.
5. **Type with character.** Simplify's serif is its identity. Wera's equivalent is Geist Mono numerals and data rows. Keep Geist, which the owner chose.
6. **Varied section layouts.** The pages that read well alternate sides and mix full-width bands, a list, a quote and a grid. Each section has a different shape.

## What to avoid, and why it reads as generated or untrustworthy

- **Outcome claims nobody can check:** "3x faster", "80% time saved", "No.1 choice", "dream job". The voice guide forbids promising outcomes.
- **Employer logo walls** that suggest users were hired there (Careerflow, Huntr). That would need permission and proof.
- **A colored word in every heading.** Careerflow highlights "dream job." and "search frustration" in blue. Wera allows one gradient moment per page.
- **Ornament instead of content.** Examples: decorative blobs around the headline (Huntr), a row of checkmark chips under the hero (Careerflow), everything centered.
- **Cookie banners over the hero** (Careerflow). Wera's analytics are cookieless. Keep them that way.
- **A small uppercase label above every heading.** Careerflow and Jobright do it. Wera's approved landing has them too, so they stay until the owner decides otherwise.

## Where Wera already stands out

- **Real, live data on the page:** today's postings with their source and age, real wages and H-1B history. None of the four shows its data this directly.
- **Honesty sections.** "What Wera won't do" and "you always press submit" have no equal on the other four.
- **A short page:** 6,346px against 9,000 to 13,000. Keep it short. Add proof, not length.
- **Color.** No competitor uses a warm accent on paper. It's recognizable, so keep it (see the wera-identity skill).

## What the owner decided, Dec 12 2026

The Dec 11 proposal (PR #417) acted on these gaps. The owner's verdict:
- **The hero: rejected.** Moving the product shot under the headline at full width "made the hero section worse". They want the hero to have character, much like the current one (headline beside the product, the gradient "Skip the noise."), without looking generated. Readable size alone doesn't make a hero.
- **One dark band: liked** ("the idea of having one dark page was awesome"). Jobs added today on a dark band, in either theme.
- **Labels over headings:** no verdict yet. Keep them.

Every landing change is still a proposal first: the slop-check skill's approval rule applies.

## Measuring again

`node scripts/benchmarks.mjs <out-dir>` saves each page as 1800px slices. It also writes `summary.json` with each page's fonts, sizes, colors, headings and buttons. Use plain headless Chromium only: a site that refuses it is skipped.

Keep the screenshots out of the repo, since they are other companies' work. After a new run, update the table above and its date.

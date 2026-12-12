// Captures competitors' public landing pages for the landing-benchmarks skill
// (.claude/skills/landing-benchmarks): screenshots in 1800px slices, plus the
// fonts, sizes, colors, headings and buttons each page uses, in summary.json.
//
//   node scripts/benchmarks.mjs <out-dir>
//
// Plain headless Chromium with its own user agent. A site that refuses it is
// recorded as refused and skipped: never disguise the client to get past that.
// Keep the output out of the repo; the screenshots are other companies' work.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const OUT = process.argv[2];
if (!OUT) {
  console.error('usage: node scripts/benchmarks.mjs <out-dir>');
  process.exit(2);
}
const SITES = {
  jobright: 'https://jobright.ai/',
  simplify: 'https://simplify.jobs/',
  teal: 'https://www.tealhq.com/',
  huntr: 'https://huntr.co/',
  careerflow: 'https://www.careerflow.ai/',
  welcometothejungle: 'https://www.welcometothejungle.com/en',
  wera: 'https://www.wera-jobs.com/',
};

const browser = await chromium.launch();
const summary = {};
for (const [name, url] of Object.entries(SITES)) {
  const dir = `${OUT}/${name}`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const page = await ctx.newPage();
  try {
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    if (!res || res.status() >= 400) {
      summary[name] = { status: res?.status() ?? null, refused: true };
      console.log(`${name}: refused (${res?.status()})`);
      continue;
    }
    await page.waitForTimeout(5000);
    // Scroll through once so lazy sections render, then back to the top.
    const height = await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 700) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
      window.scrollTo(0, 0);
      return document.documentElement.scrollHeight;
    });
    await page.waitForTimeout(1500);
    for (let y = 0, i = 0; y < Math.min(height, 9000); y += 1800, i++) {
      await page.screenshot({ path: `${dir}/slice-${i}.png`, clip: { x: 0, y, width: 1440, height: Math.min(1800, height - y) }, fullPage: true });
    }
    const data = await page.evaluate(() => {
      const style = (e) => getComputedStyle(e);
      const shown = (e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && style(e).visibility !== 'hidden';
      };
      const text = (e) => (e?.innerText ?? '').replace(/\s+/g, ' ').trim();
      const h1 = [...document.querySelectorAll('h1')].find(shown);
      const area = new Map();
      const ink = new Map();
      for (const e of [...document.querySelectorAll('body *')].slice(0, 4000)) {
        if (!shown(e)) continue;
        const s = style(e);
        const r = e.getBoundingClientRect();
        if (!/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor)) area.set(s.backgroundColor, (area.get(s.backgroundColor) ?? 0) + r.width * r.height);
        if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) ink.set(s.color, (ink.get(s.color) ?? 0) + 1);
      }
      const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([c, v]) => `${c} (${Math.round(v)})`);
      return {
        title: document.title,
        h1: text(h1),
        h1Style: h1 ? { font: style(h1).fontFamily, size: style(h1).fontSize, weight: style(h1).fontWeight, tracking: style(h1).letterSpacing, lineHeight: style(h1).lineHeight, color: style(h1).color } : null,
        bodyFont: style(document.body).fontFamily,
        bodyBackground: style(document.body).backgroundColor,
        h2: [...document.querySelectorAll('h2')].filter(shown).map(text).filter(Boolean).slice(0, 16),
        buttons: [...document.querySelectorAll('a, button')]
          .filter(shown)
          .map((e) => ({ text: text(e), background: style(e).backgroundColor, color: style(e).color, radius: style(e).borderRadius }))
          .filter((b) => b.text && b.text.length < 40 && !/rgba\(0, 0, 0, 0\)/.test(b.background))
          .slice(0, 8),
        backgrounds: top(area, 8),
        textColors: top(ink, 6),
        images: document.querySelectorAll('img').length,
        svgs: document.querySelectorAll('svg').length,
        videos: document.querySelectorAll('video').length,
      };
    });
    summary[name] = { status: res.status(), height, ...data };
    console.log(`${name}: ${res.status()}, ${height}px tall`);
  } catch (e) {
    summary[name] = { error: String(e).slice(0, 200) };
    console.log(`${name}: failed, ${String(e).slice(0, 120)}`);
  } finally {
    await ctx.close();
  }
}
writeFileSync(`${OUT}/summary.json`, JSON.stringify(summary, null, 1));
await browser.close();

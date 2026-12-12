import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// The mechanical parts of the voice guide (wera-docs/brand/voice-and-tone.md)
// and of the slop-check skill (.claude/skills/slop-check), checked on every
// component. A failure lists file:line. Fix the copy or the markup; add an
// exception only for code people never see, with the reason next to it.

const SRC = join(__dirname, '..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__fixtures__' ? [] : sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith('.d.ts') ? [path] : [];
  });
}

// Lines of code with whole-line comments left out: comments are for us, not for the reader of the page.
const lines = sources(SRC).flatMap((path) =>
  readFileSync(path, 'utf8')
    .split('\n')
    .map((text, i) => ({ where: `${relative(SRC, path)}:${i + 1}`, text }))
    .filter(({ text }) => !/^\s*(\/\/|\/\*|\*|\{\s*\/\*)/.test(text)),
);

const offending = (test: (text: string) => boolean) => lines.filter(({ text }) => test(text)).map(({ where, text }) => `${where}  ${text.trim().slice(0, 120)}`);

describe('voice and slop guard', () => {
  it('reads the components', () => {
    expect(lines.length).toBeGreaterThan(10_000);
  });

  it('has no em dash between words (a lone "—" in an empty cell is fine)', () => {
    expect(offending((t) => /[\p{L}\d.,)!?]\s*—\s*[\p{L}\d(]/u.test(t))).toEqual([]);
  });

  it('has none of the words the voice guide bans', () => {
    const banned = /\b(unlock(s|ed|ing)?|supercharg\w*|seamless(ly)?|effortless(ly)?|elevat(e|es|ed|ing)|leverag(e|es|ed|ing)|utiliz\w*|game[- ]?changer|cutting[- ]edge|powered by ai|ai[- ]powered|dream job|next[- ]level|revolutioniz\w*|skyrocket\w*)\b/i;
    expect(offending((t) => banned.test(t))).toEqual([]);
  });

  it('puts no icon in an accent-tinted tile, the stock feature-card ornament', () => {
    const tile = (t: string) =>
      /\bbg-accent\/(\[0?\.\d+\]|\d+)/.test(t) && /\bsize-(8|9|10|11|12|14)\b/.test(t) && /\brounded-(lg|xl|2xl|full)\b/.test(t) && /\b(place-items-center|justify-center)\b/.test(t);
    expect(offending(tile)).toEqual([]);
  });

  it('has no gradient text in components', () => {
    expect(offending((t) => /\bbg-clip-text\b/.test(t))).toEqual([]);
  });
});

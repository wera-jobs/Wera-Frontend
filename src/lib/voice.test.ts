import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// The mechanical parts of the voice guide (wera-docs/brand/voice-and-tone.md),
// checked on every component: copy only. Looks are the owner's call, made on
// screenshots, never by a test (accent icon tiles and the guide's one gradient
// moment are allowed). A failure lists file:line. Fix the copy; add an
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

describe('voice guard', () => {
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
});

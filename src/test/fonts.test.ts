// One typeface across the landing page, sign-in, the app and Community (#378):
// Geist, with Geist Mono for numbers. No serif or display font comes back.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css)$/.test(f) && !/\.test\./.test(f) ? [p] : [];
  });

describe('fonts', () => {
  it('uses no serif or display typeface anywhere', () => {
    const offenders = files(root).filter((f) => /font-serif|font-display|newsreader/i.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

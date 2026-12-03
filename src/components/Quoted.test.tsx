import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Quoted } from './Quoted';

describe('Quoted (#375)', () => {
  it("sets the posting's quoted words apart and keeps the rest as text", () => {
    const { container } = render(<p><Quoted text={'The work is "on-call for payments infrastructure", close to your “SRE target”.'} /></p>);
    const quotes = [...container.querySelectorAll('q')].map((q) => q.textContent);
    expect(quotes).toEqual(['on-call for payments infrastructure', 'SRE target']);
    expect(container.textContent).toBe('The work is on-call for payments infrastructure, close to your SRE target.');
  });

  it('leaves text without quotes alone', () => {
    const { container } = render(<p><Quoted text="No quotes here." /></p>);
    expect(container.querySelector('q')).toBeNull();
    expect(container.textContent).toBe('No quotes here.');
  });
});

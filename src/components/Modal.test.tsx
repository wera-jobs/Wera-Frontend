import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test/render';
import { Modal } from './Modal';

function Page() {
  const [open, setOpen] = useState(false);
  const [inner, setInner] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {open && (
        <Modal title="Outer" onClose={() => setOpen(false)}>
          <button onClick={() => setInner(true)}>More</button>
          {inner && <Modal title="Inner" onClose={() => setInner(false)}><input aria-label="Field" autoFocus /></Modal>}
        </Modal>
      )}
      <a href="#behind">Behind</a>
    </>
  );
}

describe('Dialogs keep the keyboard (#448)', () => {
  it('moves focus in, cycles Tab, closes one at a time and gives focus back', async () => {
    renderApp(<Page />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await userEvent.click(opener);
    expect(screen.getByRole('dialog', { name: 'Outer' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.tab();
    const more = screen.getByRole('button', { name: 'More' });
    expect(more).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(more).toHaveFocus();
    await userEvent.click(more);
    expect(screen.getByLabelText('Field')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Inner' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Outer' })).toBeInTheDocument();
    expect(more).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });
});

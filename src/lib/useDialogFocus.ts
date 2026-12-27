import { useEffect, useState, type RefObject } from 'react';

const open: HTMLElement[] = [];

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

const shown = (el: HTMLElement) => (typeof el.checkVisibility === 'function' ? el.checkVisibility({ visibilityProperty: true }) : true);

/** True when no other dialog opened over this one, so the keyboard is its own. */
export const isTopDialog = (el: HTMLElement | null) => el != null && open[open.length - 1] === el;

/**
 * Keeps the keyboard inside an open dialog (#448): focus moves in when it
 * opens (unless something in it already took it), Tab goes around inside,
 * and closing gives focus back to what opened it. The dialog needs
 * tabIndex={-1}. Dialogs may nest: the last one opened has the keyboard.
 */
export function useDialogFocus(ref: RefObject<HTMLElement | null>, active = true) {
  // Read while rendering: by the time effects run an autoFocus field has it.
  const [opener] = useState(() => document.activeElement);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    open.push(el);
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.defaultPrevented || !isTopDialog(el)) return;
      const all = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(shown);
      if (all.length === 0) {
        e.preventDefault();
        el.focus();
        return;
      }
      const at = document.activeElement;
      const [first, last] = [all[0], all[all.length - 1]];
      let to: HTMLElement | null = null;
      if (!el.contains(at)) to = e.shiftKey ? last : first;
      else if (e.shiftKey && (at === first || at === el)) to = last;
      else if (!e.shiftKey && at === last) to = first;
      if (!to) return;
      e.preventDefault();
      to.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      open.splice(open.indexOf(el), 1);
      const at = document.activeElement;
      // Focus moved on by itself (a link followed, another dialog) stays there.
      if (opener instanceof HTMLElement && opener.isConnected && (!at || at === document.body || el.contains(at))) opener.focus({ preventScroll: true });
    };
  }, [ref, active, opener]);
}

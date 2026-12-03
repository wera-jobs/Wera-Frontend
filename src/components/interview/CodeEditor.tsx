// The code editor of the debugging practice (#351): CodeMirror, coloured
// from the app's theme tokens so it follows light and dark. Syntax colours
// are the --code-* tokens in index.css, one set per theme: CodeMirror's own
// palette is made for a white page and goes dark blue on dark.
import { useEffect, useRef } from 'react';
import { basicSetup, EditorView } from 'codemirror';
import { EditorState, type Extension } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { indentWithTab } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { json } from '@codemirror/lang-json';

function language(path: string): Extension {
  if (/\.(m?js|cjs|ts)$/.test(path)) return javascript();
  if (path.endsWith('.py')) return python();
  if (path.endsWith('.json')) return json();
  return [];
}

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '13px', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.6' },
  '.cm-gutters': { backgroundColor: 'var(--color-surface)', color: 'var(--color-faint)', border: 'none' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'color-mix(in oklab, var(--color-accent) 6%, transparent)' },
  '.cm-cursor': { borderLeftColor: 'var(--color-text)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'color-mix(in oklab, var(--color-accent-2) 28%, transparent) !important',
  },
  '.cm-panels': { backgroundColor: 'var(--color-surface-2)', color: 'var(--color-text)' },
});

const syntax = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword, t.modifier], color: 'var(--code-keyword)' },
  { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--code-string)' },
  { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--code-number)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--code-comment)', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName))], color: 'var(--code-function)' },
  { tag: [t.className, t.typeName, t.namespace], color: 'var(--code-type)' },
  { tag: [t.propertyName, t.attributeName], color: 'var(--code-property)' },
  { tag: [t.definition(t.variableName), t.definition(t.propertyName)], color: 'var(--color-text)' },
  { tag: [t.variableName, t.self], color: 'var(--color-text)' },
  { tag: [t.operator, t.punctuation, t.bracket, t.separator], color: 'var(--code-punct)' },
  { tag: t.invalid, color: 'var(--color-bad)' },
]);

/** One file in an editor; onChange gets every edit. Read-only files cannot be typed in. */
export default function CodeEditor({
  path,
  value,
  readOnly,
  onChange,
  onRun,
}: {
  path: string;
  value: string;
  readOnly?: boolean;
  onChange: (v: string) => void;
  /** Ctrl/Cmd+Enter. */
  onRun?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const change = useRef(onChange);
  const run = useRef(onRun);
  useEffect(() => {
    change.current = onChange;
    run.current = onRun;
  });

  // A new editor per file (and per lock state); its text comes from the files the page keeps.
  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          keymap.of([indentWithTab, { key: 'Mod-Enter', run: () => (run.current?.(), true) }]),
          language(path),
          theme,
          syntaxHighlighting(syntax),
          EditorState.readOnly.of(!!readOnly),
          EditorView.editable.of(!readOnly),
          EditorView.contentAttributes.of({ 'aria-label': `Code: ${path}` }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) change.current(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
    // The value only seeds a new editor; typing flows out through onChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, readOnly]);

  return <div ref={host} className="h-full min-h-0 overflow-hidden" />;
}

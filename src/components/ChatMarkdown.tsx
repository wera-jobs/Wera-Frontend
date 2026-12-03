// The Markdown Ask Wera answers are written in (#376): paragraphs, headings,
// bullet and numbered lists, code blocks, **bold**, *italic*, `code`, https
// links, and the [source] tags shown as small chips. No HTML is interpreted:
// React escapes every piece of text.
import type { ReactNode } from 'react';
import { SOURCE_LABELS, type AssistantSource } from '../api/assistant';

const INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[(?:facts|profile|resume|job|fit|h1b|tracker)\]|https:\/\/[^\s)\]]+|\*[^*\s][^*\n]*\*)/g;

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i} className="font-semibold text-text">{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2)
      return <code key={i} className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[0.85em]">{part.slice(1, -1)}</code>;
    const tag = /^\[(\w+)\]$/.exec(part)?.[1] as AssistantSource | undefined;
    if (tag && tag in SOURCE_LABELS)
      return (
        <span key={i} title={`From your ${SOURCE_LABELS[tag].toLowerCase()}`} className="mx-0.5 inline-block rounded-md bg-accent/10 px-1.5 align-[1px] text-[10px] leading-4 font-medium whitespace-nowrap text-accent">
          {SOURCE_LABELS[tag]}
        </span>
      );
    if (part.startsWith('https://'))
      return (
        <a key={i} href={part} target="_blank" rel="nofollow noopener noreferrer" className="text-accent underline underline-offset-2">
          {part}
        </a>
      );
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

type Block =
  | { kind: 'p'; text: string }
  | { kind: 'h'; text: string }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'code'; text: string };

function blocks(src: string): Block[] {
  const out: Block[] = [];
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ kind: 'p', text: para.join('\n') });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('```')) {
      flush();
      const code: string[] = [];
      // A fence still open (the answer is streaming) runs to the end.
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i]);
      out.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    const h = /^#{1,4}\s+(.*)$/.exec(line);
    const ul = /^\s*[-*•]\s+(.*)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (h) {
      flush();
      out.push({ kind: 'h', text: h[1] });
    } else if (ul || ol) {
      flush();
      const kind = ul ? 'ul' : 'ol';
      const last = out[out.length - 1];
      if (last && last.kind === kind) last.items.push((ul ?? ol)![1]);
      else out.push({ kind, items: [(ul ?? ol)![1]] });
    } else para.push(line);
  }
  flush();
  return out;
}

/** An answer as formatted text. */
export function ChatMarkdown({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-[15px] leading-7 text-text">
      {blocks(text).map((b, i) => {
        switch (b.kind) {
          case 'h':
            return <h3 key={i} className="pt-1 text-[15px] font-semibold">{inline(b.text)}</h3>;
          case 'ul':
            return (
              <ul key={i} className="list-disc space-y-1 pl-5 marker:text-faint">
                {b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}
              </ul>
            );
          case 'ol':
            return (
              <ol key={i} className="list-decimal space-y-1 pl-5 marker:text-faint">
                {b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}
              </ol>
            );
          case 'code':
            return (
              <pre key={i} className="overflow-x-auto rounded-lg bg-surface-2 p-3 font-mono text-[13px] leading-relaxed">
                <code>{b.text}</code>
              </pre>
            );
          default:
            return <p key={i} className="whitespace-pre-line">{inline(b.text)}</p>;
        }
      })}
    </div>
  );
}


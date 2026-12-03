// The Markdown Ask Wera answers are written in (#376): paragraphs, headings,
// bullet and numbered lists, tables, code blocks, **bold**, *italic*, `code`,
// https links ([text](https://...) or bare), and the [source] tags shown as
// small chips. No HTML is interpreted: React escapes every piece of text.
// The "doc" variant sets a document (a project's README) as a readme reads.
import type { ReactNode } from 'react';
import { SOURCE_LABELS, type AssistantSource } from '../api/assistant';

const INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[(?:facts|profile|resume|job|fit|h1b|tracker)\]|\[[^\]\n]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s)\]]+|\*[^*\s][^*\n]*\*)/g;
const LINK = /^\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)$/;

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
    const link = LINK.exec(part);
    if (link)
      return (
        <a key={i} href={link[2]} target="_blank" rel="nofollow noopener noreferrer" className="text-accent underline underline-offset-2">
          {link[1]}
        </a>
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
  | { kind: 'h'; level: number; text: string }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'code'; text: string };

/** The cells of a table row: "| a | b |" or "a | b". */
function cells(line: string) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}
const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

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
    if (line.includes('|') && TABLE_RULE.test(lines[i + 1] ?? '')) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].includes('|') && lines[i].trim(); i++) rows.push(cells(lines[i]));
      i--;
      out.push({ kind: 'table', head, rows });
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    const ul = /^\s*[-*•]\s+(.*)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (h) {
      flush();
      out.push({ kind: 'h', level: h[1].length, text: h[2] });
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

const STYLE = {
  chat: {
    root: 'space-y-3 text-[15px] leading-7 text-text',
    h: () => 'pt-1 text-[15px] font-semibold',
    p: 'whitespace-pre-line',
  },
  doc: {
    root: 'space-y-4 text-[14px] leading-7 text-text',
    h: (level: number) =>
      level === 1
        ? 'border-b border-border pb-2 text-2xl font-semibold tracking-[-0.01em]'
        : level === 2
          ? 'border-b border-border pt-3 pb-1.5 text-lg font-semibold'
          : 'pt-2 text-[15px] font-semibold',
    p: '',
  },
};

/** An answer, or a document with variant "doc", as formatted text. */
export function ChatMarkdown({ text, variant = 'chat' }: { text: string; variant?: 'chat' | 'doc' }) {
  const st = STYLE[variant];
  return (
    <div className={st.root}>
      {blocks(text).map((b, i) => {
        switch (b.kind) {
          case 'h': {
            const H = variant === 'doc' ? (`h${Math.min(b.level + 1, 4)}` as 'h2' | 'h3' | 'h4') : 'h3';
            return <H key={i} className={st.h(b.level)}>{inline(b.text)}</H>;
          }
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
          case 'table':
            return (
              <div key={i} className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full border-collapse text-left text-[13px] leading-relaxed">
                  <thead className="bg-surface-2">
                    <tr>
                      {b.head.map((c, j) => <th key={j} scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">{inline(c)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j} className="border-t border-border align-top">
                        {b.head.map((_, k) => <td key={k} className="px-3 py-2">{inline(r[k] ?? '')}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'code':
            return (
              <pre key={i} className="overflow-x-auto rounded-lg bg-surface-2 p-3 font-mono text-[13px] leading-relaxed">
                <code>{b.text}</code>
              </pre>
            );
          default:
            // A readme's lines are wrapped by hand: they join into one paragraph.
            return <p key={i} className={st.p}>{inline(variant === 'doc' ? b.text.replace(/\n/g, ' ') : b.text)}</p>;
        }
      })}
    </div>
  );
}

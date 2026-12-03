// Text with the posting's own words set apart (#375): the scorer and the
// deep review quote the posting in double quotes, and those quotes are the
// evidence, so they read differently from the words around them.
import { Fragment } from 'react';

// One capture group: split puts each quote at an odd index.
const QUOTE = /["“]([^"“”]{3,240})["”]/;

export function Quoted({ text }: { text: string }) {
  return (
    <>
      {text.split(new RegExp(QUOTE.source, 'g')).map((part, i) =>
        i % 2 === 1 ? (
          <q key={i} className="rounded bg-accent-2/8 px-0.5 text-text">
            {part}
          </q>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

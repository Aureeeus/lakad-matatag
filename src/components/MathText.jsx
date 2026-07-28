import React from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

/**
 * Renders text containing LaTeX math delimiters:
 *   ... for block/display math
 *   $...$   for inline math
 * Plain text is preserved as-is.
 */
export default function MathText({ text, className = '' }) {
  if (!text) return null;
  const segments = [];
  let key = 0;
  let remaining = String(text);

  while (remaining.length > 0) {
    // Block math: $$ ... $$
    const bs = remaining.indexOf('$$');
    if (bs !== -1) {
      const be = remaining.indexOf('$$', bs + 2);
      if (be !== -1) {
        if (bs > 0) {
          segments.push(<span key={key++} style={{ whiteSpace: 'pre-line' }}>{remaining.slice(0, bs)}</span>);
        }
        const expr = remaining.slice(bs + 2, be);
        try {
          const html = katex.renderToString(expr, { throwOnError: false, displayMode: true });
          segments.push(
            <span key={key++} className='block my-2 overflow-x-auto text-center'
              dangerouslySetInnerHTML={{ __html: html }} />
          );
        } catch (e) {
          segments.push(<span key={key++}>{remaining.slice(bs, be + 2)}</span>);
        }
        remaining = remaining.slice(be + 2);
        continue;
      }
    }
    // Inline math: $ ... $
    const is_idx = remaining.indexOf('$');
    if (is_idx !== -1) {
      const ie = remaining.indexOf('$', is_idx + 1);
      if (ie !== -1 && ie > is_idx + 1) {
        const candidate = remaining.slice(is_idx + 1, ie);
        if (!candidate.includes('\n')) {
          if (is_idx > 0) {
            segments.push(<span key={key++} style={{ whiteSpace: 'pre-line' }}>{remaining.slice(0, is_idx)}</span>);
          }
          try {
            const html = katex.renderToString(candidate, { throwOnError: false, displayMode: false });
            segments.push(<span key={key++} dangerouslySetInnerHTML={{ __html: html }} />);
          } catch (e) {
            segments.push(<span key={key++}>{remaining.slice(is_idx, ie + 1)}</span>);
          }
          remaining = remaining.slice(ie + 1);
          continue;
        }
      }
    }
    segments.push(<span key={key++} style={{ whiteSpace: 'pre-line' }}>{remaining}</span>);
    break;
  }

  return <span className={className}>{segments}</span>;
}

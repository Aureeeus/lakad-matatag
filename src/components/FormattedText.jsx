import React from 'react';
import { ExternalLink } from 'lucide-react';

/**
 * Helper to parse inline markdown (bold, italic, code, links)
 */
function parseInline(text) {
  if (!text) return text;

  // Pattern for **bold**, *italic*, `code`, and [label](url)
  const regex = /(\*\*(.*?)\*\*|__(.*?)__|`([^`]+)`|\*(.*?)\*|_(.*?)_|\[([^\]]+)\]\(([^)]+)\))/g;
  const elements = [];
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      elements.push(text.slice(lastIndex, match.index));
    }

    const [fullMatch, , bold1, bold2, code, italic1, italic2, linkText, linkUrl] = match;

    if (bold1 !== undefined || bold2 !== undefined) {
      elements.push(
        <strong key={match.index} className="font-extrabold text-ink">
          {bold1 || bold2}
        </strong>
      );
    } else if (code !== undefined) {
      elements.push(
        <code key={match.index} className="rounded bg-teal-50 px-1.5 py-0.5 font-mono text-xs font-bold text-teal-800 border border-teal-100">
          {code}
        </code>
      );
    } else if (italic1 !== undefined || italic2 !== undefined) {
      elements.push(
        <em key={match.index} className="italic text-ink/90">
          {italic1 || italic2}
        </em>
      );
    } else if (linkText !== undefined && linkUrl !== undefined) {
      elements.push(
        <a
          key={match.index}
          href={linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-extrabold text-teal-700 underline decoration-teal-400 underline-offset-2 hover:text-teal-900 hover:decoration-teal-600"
        >
          <span>{linkText}</span>
          <ExternalLink size={12} className="shrink-0 opacity-80" />
        </a>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    elements.push(text.slice(lastIndex));
  }

  return elements.length > 0 ? elements : text;
}

export default function FormattedText({ content }) {
  if (!content) return null;

  // Split into lines for block-level parsing
  const lines = content.split('\n');
  const blocks = [];
  let currentList = null;

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    if (!trimmed || /^[=\-_#]{3,}$/.test(trimmed)) {
      if (currentList) {
        blocks.push(currentList);
        currentList = null;
      }
      return;
    }

    // Headings
    if (trimmed.startsWith('### ')) {
      if (currentList) { blocks.push(currentList); currentList = null; }
      blocks.push(
        <h3 key={index} className="mt-4 mb-2 font-display text-lg font-bold text-ink">
          {parseInline(trimmed.slice(4))}
        </h3>
      );
      return;
    }

    if (trimmed.startsWith('## ')) {
      if (currentList) { blocks.push(currentList); currentList = null; }
      blocks.push(
        <h2 key={index} className="mt-5 mb-2 font-display text-xl font-bold text-teal-900 border-b border-teal-100 pb-1">
          {parseInline(trimmed.slice(3))}
        </h2>
      );
      return;
    }

    if (trimmed.startsWith('# ')) {
      if (currentList) { blocks.push(currentList); currentList = null; }
      blocks.push(
        <h1 key={index} className="mt-6 mb-3 font-display text-2xl font-extrabold text-teal-950">
          {parseInline(trimmed.slice(2))}
        </h1>
      );
      return;
    }

    // Bullet lists
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const itemText = trimmed.slice(2);
      if (!currentList) {
        currentList = { type: 'ul', key: index, items: [] };
      }
      currentList.items.push(itemText);
      return;
    }

    // Numbered lists
    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (numMatch) {
      const itemText = numMatch[2];
      if (!currentList || currentList.type !== 'ol') {
        if (currentList) blocks.push(currentList);
        currentList = { type: 'ol', key: index, items: [] };
      }
      currentList.items.push(itemText);
      return;
    }

    // Regular text line
    if (currentList) {
      blocks.push(currentList);
      currentList = null;
    }

    blocks.push(
      <p key={index} className="mb-2 leading-relaxed text-ink/85">
        {parseInline(line)}
      </p>
    );
  });

  if (currentList) {
    blocks.push(currentList);
  }

  return (
    <div className="space-y-1">
      {blocks.map((block) => {
        if (block.type === 'ul') {
          return (
            <ul key={block.key} className="my-2 space-y-1.5 pl-2">
              {block.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm font-medium leading-relaxed text-ink/85">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                  <span>{parseInline(item)}</span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={block.key} className="my-2 space-y-1.5 pl-2">
              {block.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm font-medium leading-relaxed text-ink/85">
                  <span className="shrink-0 font-extrabold text-teal-600">{i + 1}.</span>
                  <span>{parseInline(item)}</span>
                </li>
              ))}
            </ol>
          );
        }

        return block;
      })}
    </div>
  );
}

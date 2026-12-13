import React from 'react';

// Small, safe Markdown subset renderer (no raw HTML passthrough).
// Supports: headings (#..####), paragraphs, bold, italic, inline code,
// fenced code blocks, links, unordered/ordered lists, blockquotes, hr.
// All text is rendered as React nodes (auto-escaped by JSX).

function sanitizeHref(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.startsWith('mailto:')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return trimmed;
  } catch {
    return null;
  }
  return null;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let n = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${n}`;
    n += 1;
    if (token.startsWith('**')) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className="rounded bg-stone-100 px-1 py-0.5 font-mono text-[0.9em] text-stone-900">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*')) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      const label = linkMatch?.[1] ?? token;
      const href = linkMatch ? sanitizeHref(linkMatch[2]) : null;
      nodes.push(
        href ? (
          <a key={key} href={href} className="font-semibold text-amber-800 underline" target={href.startsWith('http') ? '_blank' : undefined} rel={href.startsWith('http') ? 'noreferrer' : undefined}>
            {label}
          </a>
        ) : (
          <span key={key}>{label}</span>
        )
      );
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function MarkdownContent({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;
  const nextKey = () => `md-${key++}`;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) { i += 1; continue; }

    if (trimmed.startsWith('```')) {
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre key={nextKey()} className="overflow-x-auto table-scroll-x rounded-xl bg-stone-900 p-4 font-mono text-xs leading-relaxed text-stone-100">
          {buf.join('\n')}
        </pre>
      );
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const content = renderInline(heading[2], nextKey());
      const cls =
        level === 1
          ? 'text-2xl font-bold text-stone-950'
          : level === 2
            ? 'text-xl font-bold text-stone-950'
            : level === 3
              ? 'text-lg font-semibold text-stone-900'
              : 'text-base font-semibold text-stone-900';
      if (level === 1) blocks.push(<h3 key={nextKey()} className={cls}>{content}</h3>);
      else if (level === 2) blocks.push(<h4 key={nextKey()} className={cls}>{content}</h4>);
      else if (level === 3) blocks.push(<h5 key={nextKey()} className={cls}>{content}</h5>);
      else blocks.push(<h6 key={nextKey()} className={cls}>{content}</h6>);
      i += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={nextKey()} className="border-stone-200" />);
      i += 1;
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
        i += 1;
      }
      const listKey = nextKey();
      blocks.push(
        <ul key={listKey} className="list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `${listKey}-li`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      const listKey = nextKey();
      blocks.push(
        <ol key={listKey} className="list-decimal space-y-1 pl-5 text-sm leading-6 text-stone-700">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `${listKey}-li`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    if (/^\s*>/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        buf.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote key={nextKey()} className="border-l-4 border-amber-500 bg-amber-50/60 px-4 py-3 text-sm leading-6 text-stone-700">
          {renderInline(buf.join(' '), nextKey())}
        </blockquote>
      );
      continue;
    }

    const para: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s|```|\s*[-*+]\s|\s*\d+\.\s|\s*>)/.test(lines[i])
    ) {
      para.push(lines[i].trim());
      i += 1;
    }
    blocks.push(
      <p key={nextKey()} className="text-sm leading-6 text-stone-700">
        {renderInline(para.join(' '), nextKey())}
      </p>
    );
  }

  return <div className="space-y-4">{blocks}</div>;
}


'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';

type Report = { slug: string; a: string; b: string; labs: string };

export default function Reports({ items }: { items: Report[] }) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(9);
  const words = query.toLowerCase().trim().split(/\s+/);
  const results = items.filter(({ a, b, labs }) => {
    const text = `${a} vs ${b} ${labs}`.toLowerCase();
    return words.every(word => text.includes(word));
  });
  return (
    <section id="reports" className="reports">
      <div className="bench-title">
        <h2>Comparison reports</h2>
        <label>
          <Search size={16} />
          <input type="search" placeholder="Find a model or provider" aria-label="Search comparison reports"
            value={query} onChange={e => { setQuery(e.target.value); setLimit(9); }} />
        </label>
      </div>
      <p role="status">{results.length ? `Showing ${Math.min(limit, results.length)} of ${results.length} reports` : 'No reports found. Try another name or choose models above.'}</p>
      <ul>
        {results.slice(0, limit).map(({ slug, a, b }) => (
          <li key={slug}>
            <Link href={`/compare/${slug}`} prefetch={false}>
              <span>{a}<small> vs </small>{b}</span><ArrowUpRight size={18} />
            </Link>
          </li>
        ))}
      </ul>
      {limit < results.length && <button type="button" onClick={() => setLimit(limit + 18)}>Show more reports</button>}
    </section>
  );
}

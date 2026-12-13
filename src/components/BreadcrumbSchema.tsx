import React from 'react';

export interface BreadcrumbCrumb {
  name: string;
  href: string;
}

const BASE_URL = 'https://promptbill.online';

export function BreadcrumbSchema({ items }: { items: BreadcrumbCrumb[] }) {
  const fullTrail: BreadcrumbCrumb[] = [{ name: 'Home', href: '/' }, ...items];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: fullTrail.map((crumb, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: crumb.name,
      item: `${BASE_URL}${crumb.href === '/' ? '' : crumb.href}`,
    })),
  };

  // Structured data only — no visible trail is rendered.
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}

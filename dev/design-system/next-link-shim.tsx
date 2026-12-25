import React from 'react';

type LinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  prefetch?: boolean;
};

/** Lightweight next/link shim for the standalone dev-only design-system showcase. */
export default function Link({ href, prefetch: _prefetch, onClick, ...props }: LinkProps) {
  void _prefetch;
  return (
    <a
      href={href}
      onClick={(e) => {
        if (href.startsWith('/')) e.preventDefault();
        onClick?.(e);
      }}
      {...props}
    />
  );
}

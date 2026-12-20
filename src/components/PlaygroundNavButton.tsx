'use client';

import type { MouseEvent } from 'react';
import { Play } from 'lucide-react';
import { NavLink } from './NavLink';

export function PlaygroundNavButton({
  href = '/playground', active, className = '', prefetch, onClick,
}: {
  href?: string;
  active?: boolean;
  className?: string;
  prefetch?: boolean;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <NavLink href={href} prefetch={prefetch} onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`playground-link ${className}`}
      icon={<Play size={15} strokeWidth={2.5} fill="currentColor" aria-hidden="true"/>}>
      Playground
    </NavLink>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { useLinkStatus } from 'next/link';
import { LoaderCircle } from 'lucide-react';

function PendingSpinner({ className = 'h-3.5 w-3.5 animate-spin' }: { className?: string }) {
  return <LoaderCircle className={className} aria-hidden="true" />;
}

function LinkStatusSlot({
  icon,
  showSpinner,
  spinnerClassName,
  children,
}: {
  icon?: React.ReactNode;
  showSpinner: boolean;
  spinnerClassName: string;
  children: React.ReactNode | ((pending: boolean) => React.ReactNode);
}) {
  const { pending } = useLinkStatus();
  return (
    <>
      {showSpinner && pending ? (
        <PendingSpinner className={spinnerClassName} />
      ) : showSpinner ? (
        icon
      ) : null}
      {typeof children === 'function' ? children(pending) : children}
    </>
  );
}

type NavLinkProps = Omit<React.ComponentProps<typeof Link>, 'href' | 'children'> & {
  href: string;
  /** Leading icon node, swapped for a spinner while navigation is pending. */
  icon?: React.ReactNode;
  /** Spinner classes; size it to match `icon` so the swap never shifts layout. */
  spinnerClassName?: string;
  /** Swap the leading icon for a spinner on pending. Default true. */
  showPendingSpinner?: boolean;
  children: React.ReactNode | ((pending: boolean) => React.ReactNode);
};

export function NavLink({
  href,
  icon,
  spinnerClassName = 'h-3.5 w-3.5 shrink-0 animate-spin',
  showPendingSpinner = true,
  prefetch = false,
  children,
  className,
  ...rest
}: NavLinkProps) {
  return (
    <Link href={href} prefetch={prefetch} className={className} {...rest}>
      <LinkStatusSlot icon={icon} showSpinner={showPendingSpinner} spinnerClassName={spinnerClassName}>
        {children}
      </LinkStatusSlot>
    </Link>
  );
}

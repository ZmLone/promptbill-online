'use client';

import React from 'react';
import Link from 'next/link';
import { useLinkStatus } from 'next/link';
import { LoaderCircle } from 'lucide-react';

/**
 * Link wrapper that acknowledges a navigation click IMMEDIATELY.
 *
 * Problem it solves: dynamic routes (/leaderboard, /playground,
 * /compare, ...) are not prerendered, so after a tap the server takes
 * a beat to respond and the previous UI sits dead — the click feels
 * lost. useLinkStatus (Next 15) flips to `pending` the moment the
 * click is accepted and stays there until the new route commits, so
 * the clicked control can swap its icon for a spinner right away:
 * "accept the click, fake-load until the server responds."
 *
 * Notes:
 *  - Must be used as a DESCENDANT of <Link> (this component renders
 *    the <Link> itself and the status hook below reads its context).
 *  - Pending styling is pure visual (aria-busy); the link remains a
 *    real anchor with real href/prefetch behaviour.
 *  - The spinner replaces the leading icon slot when `pendingIcon`
 *    handling is enabled via the render-prop style used here:
 *    children may be a ReactNode OR a function (pending) => ReactNode.
 */

function PendingSpinner({ className = 'h-3.5 w-3.5 animate-spin' }: { className?: string }) {
  return <LoaderCircle className={className} aria-hidden="true" />;
}

/**
 * Delay-before-show spinner: renders the normal icon immediately;
 * only if navigation is still pending after 200ms does it swap to a
 * spinner SIZED TO THE ICON SLOT, so fast navigations never flash
 * and slow ones never shift layout. Settles back to the icon the
 * moment pending clears.
 */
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
  // "Slow pending" via useSyncExternalStore: subscribe to a 200ms timer
  // while pending; server snapshot is always false (no clock on server).
  const slowPending = React.useSyncExternalStore(
    (onStoreChange) => {
      if (!pending) return () => undefined;
      const t = window.setTimeout(onStoreChange, 200);
      return () => window.clearTimeout(t);
    },
    () => pending,
    () => false,
  );

  return (
    <>
      {showSpinner && slowPending ? (
        <PendingSpinner className={spinnerClassName} />
      ) : showSpinner ? (
        icon
      ) : null}
      {typeof children === 'function' ? children(slowPending) : children}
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
  children,
  className,
  ...rest
}: NavLinkProps) {
  return (
    <Link href={href} className={className} {...rest}>
      <LinkStatusSlot icon={icon} showSpinner={showPendingSpinner} spinnerClassName={spinnerClassName}>
        {children}
      </LinkStatusSlot>
    </Link>
  );
}

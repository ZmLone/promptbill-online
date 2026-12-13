"use client";

import React, { useEffect, useRef, useState } from "react";

export function FixedSideRail({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const asideRef = useRef<HTMLElement>(null);
  // 68px fixed site header + 16px breathing room.
  const [topOffset, setTopOffset] = useState<number>(84);

  useEffect(() => {
    const DEFAULT_TOP = 84;
    const FOOTER_GAP = 16;

    const updatePosition = () => {
      if (window.innerWidth < 1024) {
        setTopOffset(DEFAULT_TOP);
        return;
      }

      const asideEl = asideRef.current;
      const footerEl = document.querySelector("footer");
      if (!asideEl || !footerEl) {
        setTopOffset(DEFAULT_TOP);
        return;
      }

      const railHeight = asideEl.offsetHeight;
      const footerTop = footerEl.getBoundingClientRect().top;
      const maxAllowedTop = footerTop - railHeight - FOOTER_GAP;

      setTopOffset(Math.min(DEFAULT_TOP, maxAllowedTop));
    };

    updatePosition();
    window.addEventListener("scroll", updatePosition, { passive: true });
    window.addEventListener("resize", updatePosition, { passive: true });

    const observer = new ResizeObserver(updatePosition);
    if (asideRef.current) observer.observe(asideRef.current);
    const footerEl = document.querySelector("footer");
    if (footerEl) observer.observe(footerEl);

    return () => {
      window.removeEventListener("scroll", updatePosition);
      window.removeEventListener("resize", updatePosition);
      observer.disconnect();
    };
  }, []);

  return (
    <aside
      ref={asideRef}
      aria-label="Model navigation sidebar"
      style={{ top: `${topOffset}px` }}
      className={`w-full px-4 pt-4 sm:px-6 lg:fixed lg:left-4 lg:z-30 lg:w-[232px] lg:px-0 lg:pt-0 ${className}`}
    >
      {children}
    </aside>
  );
}

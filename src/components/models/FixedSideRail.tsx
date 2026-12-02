"use client";

import React, { useEffect, useState } from "react";

export function FixedSideRail({ children }: { children: React.ReactNode }) {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  if (!isDesktop) {
    return <aside className="w-full px-4 pt-4 sm:px-6">{children}</aside>;
  }

  return (
    <aside
      style={{
        position: "fixed",
        top: "66px",
        left: "16px",
        bottom: "16px",
        width: "232px",
        zIndex: 20,
        overflowY: "auto",
      }}
      className="pr-1"
    >
      {children}
    </aside>
  );
}

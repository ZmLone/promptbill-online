"use client";

import React, { useState } from "react";
import { exportElementAsPng } from "../../lib/chartExport";

interface ShareChartActionProps {
  targetId: string;
  fileName: string;
  shareTitle: string;
  shareText: string;
  shareUrl?: string;
}

export function ShareChartAction({
  targetId,
  fileName,
  shareTitle,
  shareText,
  shareUrl,
}: ShareChartActionProps) {
  const [status, setStatus] = useState<"idle" | "exporting" | "copied">("idle");

  const handleDownloadPng = async () => {
    setStatus("exporting");
    const res = await exportElementAsPng(targetId, fileName);
    setStatus("idle");
    if (!res.ok && res.error && typeof window !== "undefined") {
      window.alert(res.error);
    }
  };

  const handleShareX = () => {
    if (typeof window === "undefined") return;
    const url = shareUrl || window.location.href;
    const tweetText = `${shareText}\n\n${shareTitle}`.trim();
    const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(
      tweetText
    )}&url=${encodeURIComponent(url)}`;
    window.open(intentUrl, "_blank", "noopener,noreferrer");
  };

  const handleCopyLink = async () => {
    if (typeof window === "undefined") return;
    const url = shareUrl || window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
      setTimeout(() => setStatus("idle"), 1800);
    } catch {
      setStatus("idle");
    }
  };

  return (
    <div
      data-no-export="true"
      className="inline-flex flex-wrap items-center gap-1.5 text-xs"
    >
      <button
        type="button"
        onClick={handleDownloadPng}
        disabled={status === "exporting"}
        className="pb-btn-secondary pb-btn-sm !text-[11px]"
        title="Download PNG snapshot"
      >
        {status === "exporting" ? "Saving..." : "PNG"}
      </button>
      <button
        type="button"
        onClick={handleShareX}
        className="pb-btn-secondary pb-btn-sm !text-[11px]"
        title="Share on X"
      >
        Share on X
      </button>
      <button
        type="button"
        onClick={handleCopyLink}
        className="pb-btn-secondary pb-btn-sm !text-[11px]"
        title="Copy chart link"
      >
        {status === "copied" ? "Copied" : "Copy Link"}
      </button>
    </div>
  );
}

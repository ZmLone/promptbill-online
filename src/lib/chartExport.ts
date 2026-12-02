export async function exportElementAsPng(
  elementId: string,
  fileNameBase = "promptbill-chart"
): Promise<{ ok: boolean; error?: string }> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { ok: false, error: "Export is only supported in browser." };
  }

  const target = document.getElementById(elementId);
  if (!target) {
    return { ok: false, error: `Could not find chart element #${elementId}.` };
  }

  try {
    const rect = target.getBoundingClientRect();
    const width = Math.max(600, Math.round(rect.width || 1000));
    const height = Math.max(320, Math.round(rect.height || 520));

    const clone = target.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("button, select, input, [data-no-export='true']").forEach((el) => {
      el.remove();
    });

    const sourceInputs = Array.from(target.querySelectorAll("input, select, textarea"));
    const clonedInputs = Array.from(clone.querySelectorAll("input, select, textarea"));
    sourceInputs.forEach((src, i) => {
      const dst = clonedInputs[i];
      if (!dst) return;
      if (src instanceof HTMLSelectElement) {
        const span = document.createElement("span");
        span.textContent = src.options[src.selectedIndex]?.text || src.value;
        span.className = "font-mono text-xs font-semibold text-stone-700";
        dst.replaceWith(span);
      } else if (src instanceof HTMLInputElement) {
        const span = document.createElement("span");
        span.textContent = src.value;
        span.className = "font-mono text-xs font-semibold text-stone-700";
        dst.replaceWith(span);
      }
    });

    const serialized = new XMLSerializer().serializeToString(clone);
    const escapedHtml = serialized
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

    const svgForeignObject = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
        <foreignObject width="100%" height="100%">
          <div xmlns="http://www.w3.org/1999/xhtml" style="width:${width}px;height:${height}px;background:#ffffff;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;color:#1c1917;">
            ${serialized}
          </div>
        </foreignObject>
      </svg>
    `.trim();

    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgForeignObject)}`;

    const img = new Image();
    img.crossOrigin = "anonymous";

    const loaded = await new Promise<boolean>((resolve) => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = dataUrl;
    });

    const canvas = document.createElement("canvas");
    const scale = 2;
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { ok: false, error: "Canvas context unavailable." };
    }

    ctx.scale(scale, scale);
    ctx.fillStyle = "#fffbf5";
    ctx.fillRect(0, 0, width, height);

    if (loaded) {
      ctx.drawImage(img, 0, 0, width, height);
    } else {
      ctx.fillStyle = "#1c1917";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(target.textContent?.slice(0, 90) || "PromptBill Chart", 24, 48);
      void escapedHtml;
    }

    ctx.fillStyle = "#78716c";
    ctx.font = "600 12px monospace";
    ctx.fillText("promptbill.online", width - 140, height - 16);

    const pngDataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.download = `${fileNameBase}.png`;
    link.href = pngDataUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to export chart image.",
    };
  }
}

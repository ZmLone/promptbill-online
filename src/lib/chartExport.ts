export interface ShareCardPayload {
  title: string;
  subtitle: string;
  metricBadge: string;
  footerNote?: string;
  svgElement: SVGSVGElement | null;
  filename: string;
}

function inlineSvgStyles(source: SVGSVGElement, clone: SVGSVGElement) {
  const srcElements = source.querySelectorAll('*');
  const cloneElements = clone.querySelectorAll('*');
  srcElements.forEach((srcEl, idx) => {
    const targetEl = cloneElements[idx] as SVGElement | undefined;
    if (!targetEl) return;
    const computed = window.getComputedStyle(srcEl);
    const props = [
      'fill',
      'stroke',
      'stroke-width',
      'stroke-dasharray',
      'stroke-linecap',
      'opacity',
      'font-family',
      'font-size',
      'font-weight',
      'letter-spacing',
    ];
    for (const p of props) {
      const val = computed.getPropertyValue(p);
      if (val) {
        targetEl.style.setProperty(p, val);
      }
    }
  });
}

export async function exportSocialChartPng({
  title,
  subtitle,
  metricBadge,
  footerNote = 'Verified API Pricing & Benchmarks · promptbill.online',
  svgElement,
  filename,
}: ShareCardPayload): Promise<void> {
  if (!svgElement || typeof window === 'undefined') return;

  const width = 1200;
  const height = 675;
  const dpr = 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(dpr, dpr);

  // Clean editorial background
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#fffbf5');
  bgGrad.addColorStop(0.55, '#ffffff');
  bgGrad.addColorStop(1, '#f8fafc');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle outer frame
  ctx.strokeStyle = '#fed7aa';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Brand pill top-left
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(46, 40, 142, 30, 15);
  ctx.fill();

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('PROMPTBILL.ONLINE', 62, 59);

  // Metric highlight badge top-right
  ctx.fillStyle = '#fff7ed';
  ctx.strokeStyle = '#fdba74';
  ctx.lineWidth = 1.5;
  const badgeWidth = Math.max(220, metricBadge.length * 8.2 + 32);
  ctx.beginPath();
  ctx.roundRect(width - 46 - badgeWidth, 40, badgeWidth, 30, 15);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#9a3412';
  ctx.font = '700 12px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(metricBadge, width - 62, 59);
  ctx.textAlign = 'left';

  // Card Title & Subtitle
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 28px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.fillText(title, 46, 108);

  ctx.fillStyle = '#475569';
  ctx.font = '500 15px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, 46, 134);

  // Serialize SVG
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  inlineSvgStyles(svgElement, clone);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const vb = svgElement.viewBox.baseVal;
  const svgW = vb && vb.width ? vb.width : 820;
  const svgH = vb && vb.height ? vb.height : 360;
  clone.setAttribute('width', String(svgW));
  clone.setAttribute('height', String(svgH));

  const xml = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });

    // Inner chart container
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(46, 154, width - 92, 456, 16);
    ctx.fill();
    ctx.stroke();

    const targetW = width - 132;
    const targetH = 424;
    const scale = Math.min(targetW / svgW, targetH / svgH);
    const drawW = svgW * scale;
    const drawH = svgH * scale;
    const drawX = 46 + (width - 92 - drawW) / 2;
    const drawY = 154 + (456 - drawH) / 2;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    // Footer bar
    ctx.fillStyle = '#64748b';
    ctx.font = '600 13px ui-sans-serif, system-ui, -apple-system, sans-serif';
    ctx.fillText(footerNote, 46, height - 32);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(new Date().toISOString().slice(0, 10), width - 46, height - 32);
    ctx.textAlign = 'left';

    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function buildXShareIntentUrl(text: string, pageUrl?: string): string {
  const params = new URLSearchParams();
  params.set('text', text);
  if (pageUrl) {
    params.set('url', pageUrl);
  }
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}

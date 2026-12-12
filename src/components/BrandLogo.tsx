import Image from "next/image";
import Link from "next/link";

interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function BrandLogo({
  size = 28,
  showWordmark = true,
  className = "",
}: BrandLogoProps) {
  return (
    <Link
      href="/"
      aria-label="PromptBill Home"
      className={`inline-flex items-center gap-2.5 font-semibold tracking-tight ${className}`}
    >
      <Image
        src="/logo.png"
        alt="PromptBill Logo"
        width={size}
        height={size}
        priority
        className="rounded-lg shrink-0"
      />
      {showWordmark && (
        <span className="text-base sm:text-lg font-bold tracking-tight">
          Prompt<span className="text-emerald-700">Bill</span>
        </span>
      )}
    </Link>
  );
}

import Image from 'next/image';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 38, className = '' }: BrandMarkProps) {
  return (
    <Image
      src="/logo.png?v=2"
      alt="PromptBill"
      width={size}
      height={size}
      priority
      unoptimized
      className={`rounded-xl shrink-0 object-contain ${className}`}
    />
  );
}

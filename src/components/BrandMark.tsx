import Image from 'next/image';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 38, className = '' }: BrandMarkProps) {
  const src = size <= 48 ? '/favicon-48x48.png' : '/logo.png?v=2';

  return (
    <Image
      src={src}
      alt="PromptBill"
      width={size}
      height={size}
      unoptimized
      className={`rounded-xl shrink-0 object-contain ${className}`}
    />
  );
}

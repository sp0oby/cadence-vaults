import { cn } from "@/lib/utils";

interface TokenIconProps {
  symbol: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  sm: { box: "h-7 w-7", svg: 14 },
  md: { box: "h-9 w-9", svg: 18 },
  lg: { box: "h-12 w-12", svg: 24 },
};

/**
 * Token icon — a dark circular badge with a monochrome white logo inside.
 * Logos are inlined SVGs so they scale crisply and inherit color.
 */
export function TokenIcon({ symbol, size = "md", className }: TokenIconProps) {
  const sz = SIZE_MAP[size];
  const normalized = symbol.replace(/^m/i, "").toUpperCase();

  return (
    <div
      className={cn(
        "flex items-center justify-center rounded-full bg-foreground text-background shrink-0",
        sz.box,
        className
      )}
    >
      {normalized === "ETH" || normalized === "WETH" ? (
        <EthLogo size={sz.svg} />
      ) : normalized === "USDC" ? (
        <UsdcLogo size={sz.svg} />
      ) : (
        <span className="text-xs font-semibold">{normalized.slice(0, 2)}</span>
      )}
    </div>
  );
}

/** Ethereum logo, monochrome. */
function EthLogo({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 417" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path d="M127.961 0l-2.795 9.5v275.668l2.795 2.79 127.962-75.638z" opacity="0.9" />
      <path d="M127.962 0L0 212.32l127.962 75.639V154.158z" />
      <path d="M127.961 312.187l-1.575 1.92v98.199l1.575 4.6L256 236.587z" opacity="0.9" />
      <path d="M127.962 416.905v-104.72L0 236.585z" />
      <path d="M127.961 287.958l127.96-75.637-127.96-58.162z" opacity="0.6" />
      <path d="M0 212.32l127.96 75.638V154.159z" opacity="0.7" />
    </svg>
  );
}

/** USDC logo, monochrome (simplified circle "C" mark from Centre). */
function UsdcLogo({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path d="M19.5 23.5c4-1.5 6-4 6-7.5s-2-6-6-7.5c-.5-.2-1-.5-1-1V5c5 1.5 8.5 5 8.5 11s-3.5 9.5-8.5 11v-2.5c0-.5.5-.8 1-1zM12.5 23.5c.5.2 1 .5 1 1V27c-5-1.5-8.5-5-8.5-11s3.5-9.5 8.5-11v2.5c0 .5-.5.8-1 1-4 1.5-6 4-6 7.5s2 6 6 7.5z" />
      <path d="M16.75 14.5c-2.84-.74-3.75-1.49-3.75-2.69 0-1.37 1.34-2.32 3.59-2.32 1.69 0 2.94.27 3.85.6.45.16.55.05.6-.32l.18-1.13c.04-.27-.04-.43-.32-.55-.78-.31-1.94-.55-3.41-.6V6.06c0-.32-.18-.5-.5-.5h-.99c-.32 0-.5.18-.5.5v1.45c-2.66.18-4.43 1.6-4.43 3.71 0 2.32 1.43 3.43 4.62 4.16 2.5.62 3.18 1.41 3.18 2.55 0 1.18-1.06 2-3.5 2-1.86 0-3.06-.32-4.07-.71-.45-.18-.6-.05-.65.32l-.18 1.18c-.04.27.04.43.32.55.95.39 2.36.66 3.85.71v1.55c0 .32.18.5.5.5h.99c.32 0 .5-.18.5-.5v-1.55c2.79-.27 4.55-1.69 4.55-3.93 0-2.39-1.34-3.43-4.43-4.07z" />
    </svg>
  );
}

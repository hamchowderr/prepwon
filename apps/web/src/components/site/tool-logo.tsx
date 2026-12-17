import { cn } from "@/lib/utils";

/** A brand logo on a small paper tile. Logos are served from /public/logos. */
export function ToolLogo({
  src,
  alt,
  size = 18,
  className,
}: {
  src: string;
  alt: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-[30px] w-[30px] flex-none items-center justify-center rounded-[8px] bg-[#fffefa]",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        className="flex-none object-contain"
        style={{ width: size, height: size }}
      />
    </span>
  );
}

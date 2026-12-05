import React from "react";

interface BrandLogoProps {
  size?: "sm" | "lg";
  className?: string;
}

/**
 * Official FlexBox brand mark + wordmark downloaded directly from Figma.
 * - "sm": 34x36 mark + 90x18.5 wordmark (Member Beranda header & Admin Sidebar)
 * - "lg": 34x36 mark + 121x25 wordmark (Auth Login & Activate screens)
 */
export function BrandLogo({ size = "sm", className = "" }: BrandLogoProps) {
  const isLarge = size === "lg";
  return (
    <div className={`inline-flex items-center gap-[10px] select-none ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/flexbox-logo-mark.png"
        alt="FlexBox"
        width={34}
        height={36}
        className="h-[36px] w-[34px] shrink-0 object-contain"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/flexbox-wordmark.png"
        alt="FlexBox"
        width={isLarge ? 121 : 90}
        height={isLarge ? 25 : 19}
        className={
          isLarge
            ? "h-[25px] w-[121px] shrink-0 object-contain"
            : "h-[18.5px] w-[90px] shrink-0 object-contain"
        }
      />
    </div>
  );
}

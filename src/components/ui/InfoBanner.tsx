import React from "react";
import { Info } from "lucide-react";

interface InfoBannerProps {
  title: string;
  description: string;
  tone?: "blue" | "neutral";
  className?: string;
}

export function InfoBanner({
  title,
  description,
  tone = "blue",
  className = "",
}: InfoBannerProps) {
  const isBlue = tone === "blue";
  return (
    <div
      className={`flex items-start gap-3 rounded-[10px] px-4 py-3.5 ${
        isBlue ? "bg-[#deebff]" : "bg-[#eaf0f9]"
      } ${className}`}
    >
      <Info
        className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${
          isBlue ? "text-[#2052a0]" : "text-[#4a5d7a]"
        }`}
        strokeWidth={1.8}
      />
      <div className="min-w-0">
        <p
          className={`text-[13px] font-bold leading-snug ${
            isBlue ? "text-[#183a71]" : "text-[#162644]"
          }`}
        >
          {title}
        </p>
        <p
          className={`mt-0.5 text-[12.5px] leading-relaxed ${
            isBlue ? "text-[#2052a0]" : "text-[#4a5d7a]"
          }`}
        >
          {description}
        </p>
      </div>
    </div>
  );
}

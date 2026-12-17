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
        isBlue ? "bg-fb-blue-soft" : "bg-fb-slate-muted"
      } ${className}`}
    >
      <Info
        className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${
          isBlue ? "text-fb-blue" : "text-fb-ink-secondary"
        }`}
        strokeWidth={1.8}
      />
      <div className="min-w-0">
        <p
          className={`text-[13px] font-bold leading-snug ${
            isBlue ? "text-fb-navy" : "text-fb-ink"
          }`}
        >
          {title}
        </p>
        <p
          className={`mt-0.5 text-[12.5px] leading-relaxed ${
            isBlue ? "text-fb-blue" : "text-fb-ink-secondary"
          }`}
        >
          {description}
        </p>
      </div>
    </div>
  );
}

import React from "react";

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[12px] border border-[#d8e2f2] bg-white ${className}`}
    >
      {children}
    </div>
  );
}

export function Avatar({
  initials,
  size = "md",
  className = "",
}: {
  initials: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims =
    size === "lg"
      ? "h-[56px] w-[56px] text-[18px]"
      : size === "sm"
        ? "h-[36px] w-[36px] text-[12px]"
        : "h-[40px] w-[40px] text-[13px]";

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#deebff] font-bold text-[#183a71] select-none ${dims} ${className}`}
    >
      {initials}
    </div>
  );
}

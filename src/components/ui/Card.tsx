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
      className={`rounded-2xl border border-fb-border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}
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
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-fb-blue-soft font-bold text-fb-navy select-none ${dims} ${className}`}
    >
      {initials}
    </div>
  );
}

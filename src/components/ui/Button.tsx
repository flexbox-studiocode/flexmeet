"use client";

import React from "react";

type ButtonVariant =
  | "primary"
  | "secondary"
  | "soft"
  | "accent"
  | "ghost";

type ButtonSize = "md" | "sm";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-fb-blue text-white hover:bg-blue-800 active:bg-blue-900 border border-transparent shadow-[0_1px_2px_rgba(15,23,42,0.08)]",
  secondary:
    "bg-white text-fb-ink hover:bg-fb-slate-muted active:bg-fb-slate-soft border border-fb-border-strong",
  soft:
    "bg-fb-slate-soft text-fb-ink hover:bg-slate-200 active:bg-slate-300/80 border border-transparent",
  accent:
    "bg-fb-blue-light text-fb-navy hover:bg-blue-200 active:bg-blue-300/80 border border-transparent",
  ghost:
    "bg-transparent text-fb-ink hover:bg-fb-slate-soft/75 border border-transparent",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: "min-h-[46px] px-5 text-[14px]",
  sm: "min-h-[42px] px-4 text-[13px]",
};

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  leftIcon,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>}
      <span>{children}</span>
    </button>
  );
}

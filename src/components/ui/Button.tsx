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
    "bg-fb-navy text-white hover:bg-fb-navy-hover active:bg-teal-950 border border-transparent",
  secondary:
    "bg-white text-fb-ink hover:bg-slate-50 active:bg-slate-100 border border-fb-border",
  soft:
    "bg-fb-slate-soft text-fb-ink hover:bg-slate-200 active:bg-[#cfe0f5] border border-transparent",
  accent:
    "bg-fb-blue-light text-fb-ink hover:bg-teal-200 active:bg-teal-300 border border-transparent",
  ghost:
    "bg-transparent text-fb-ink hover:bg-fb-slate-soft/60 border border-transparent",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: "h-[46px] px-5 text-[14px]",
  sm: "h-[40px] px-4 text-[13px]",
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
      className={`inline-flex items-center justify-center gap-2 rounded-[8px] font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>}
      <span>{children}</span>
    </button>
  );
}

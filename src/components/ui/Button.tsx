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
    "bg-[#183a71] text-white hover:bg-[#122d59] active:bg-[#0e2347] border border-transparent",
  secondary:
    "bg-white text-[#162644] hover:bg-[#f7faff] active:bg-[#edf3fc] border border-[#d8e2f2]",
  soft:
    "bg-[#e8eff9] text-[#162644] hover:bg-[#dce7f7] active:bg-[#cfe0f5] border border-transparent",
  accent:
    "bg-[#bedaff] text-[#162644] hover:bg-[#a9ceff] active:bg-[#95c2ff] border border-transparent",
  ghost:
    "bg-transparent text-[#162644] hover:bg-[#e8eff9]/60 border border-transparent",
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

"use client";

import React, { useState } from "react";
import { ChevronDown, Eye, EyeOff } from "lucide-react";

export interface FieldProps {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  required = false,
  children,
  className = "",
}: FieldProps) {
  return (
    <div className={`space-y-2 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="block text-[13px] font-bold text-fb-ink"
      >
        {label}
        {required && (
          <span aria-hidden="true" className="ml-1 text-[#9f2d2d]">
            *
          </span>
        )}
      </label>
      {children}
      {error && (
        <p role="alert" className="text-[12px] font-medium text-[#9f2d2d]">
          {error}
        </p>
      )}
      {!error && hint && (
        <p className="text-[12px] text-fb-ink-secondary">{hint}</p>
      )}
    </div>
  );
}

export const TextInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { rightIcon?: React.ReactNode }
>(function TextInput({ className = "", rightIcon, ...props }, ref) {
  return (
    <div className="relative">
      <input
        ref={ref}
        className={`h-[44px] w-full rounded-[8px] border border-fb-border bg-white px-3.5 text-[14px] text-fb-ink placeholder:text-fb-ink-secondary transition-colors focus:border-fb-blue focus:outline-none disabled:bg-fb-bg disabled:text-fb-ink-secondary ${
          rightIcon ? "pr-10" : ""
        } ${className}`}
        {...props}
      />
      {rightIcon && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fb-ink-secondary">
          {rightIcon}
        </span>
      )}
    </div>
  );
});

/**
 * Password input with an accessible show/hide toggle. The toggle only changes
 * the input `type`; the submitted value is untouched.
 */
export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(function PasswordInput({ className = "", ...props }, ref) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        ref={ref}
        type={visible ? "text" : "password"}
        className={`h-[44px] w-full rounded-[8px] border border-fb-border bg-white px-3.5 pr-11 text-[14px] text-fb-ink placeholder:text-fb-ink-secondary transition-colors focus:border-fb-blue focus:outline-none disabled:bg-fb-bg disabled:text-fb-ink-secondary ${className}`}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        aria-pressed={visible}
        className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[6px] text-fb-ink-secondary transition-colors hover:bg-fb-slate-soft hover:text-fb-ink cursor-pointer"
      >
        {visible ? (
          <EyeOff className="h-[17px] w-[17px]" strokeWidth={1.9} />
        ) : (
          <Eye className="h-[17px] w-[17px]" strokeWidth={1.9} />
        )}
      </button>
    </div>
  );
});

export const TextArea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function TextArea({ className = "", ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={`min-h-[96px] w-full rounded-[8px] border border-fb-border bg-white p-3.5 text-[14px] text-fb-ink placeholder:text-fb-ink-secondary transition-colors focus:border-fb-blue focus:outline-none ${className}`}
      {...props}
    />
  );
});

export const SelectInput = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(function SelectInput({ className = "", children, ...props }, ref) {
  return (
    <div className="relative">
      <select
        ref={ref}
        className={`h-[44px] w-full appearance-none rounded-[8px] border border-fb-border bg-white pl-3.5 pr-10 text-[14px] text-fb-ink transition-colors focus:border-fb-blue focus:outline-none ${className}`}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fb-ink-secondary"
        strokeWidth={2}
      />
    </div>
  );
});

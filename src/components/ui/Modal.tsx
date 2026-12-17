"use client";

import React, { useEffect } from "react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  icon,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-fb-ink/50 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[440px] rounded-[14px] border border-fb-border bg-white p-6 shadow-xl">
        {icon && (
          <div className="mb-4 inline-flex h-[42px] w-[42px] items-center justify-center rounded-[8px] bg-fb-slate-soft text-fb-navy">
            {icon}
          </div>
        )}
        <h2
          id="modal-title"
          className="text-[22px] font-bold tracking-[-0.01em] text-fb-ink"
        >
          {title}
        </h2>
        {description && (
          <p className="mt-2 text-[14px] leading-relaxed text-fb-ink-secondary">
            {description}
          </p>
        )}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

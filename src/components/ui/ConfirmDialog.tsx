"use client";

import React, { useEffect, useId, useRef } from "react";
import { AlertTriangle, Ban, Check, Clock, KeyRound, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

export type ConfirmDialogAction =
  | "delete"
  | "cancel"
  | "close-attendance"
  | "regenerate-qr"
  | "regenerate-token"
  | "approve"
  | "reject"
  | "important";

const CONFIG: Record<ConfirmDialogAction, { icon: React.ElementType; tone: string; confirm: string }> = {
  delete: { icon: Trash2, tone: "bg-rose-50 text-rose-700", confirm: "Hapus permanen" },
  cancel: { icon: Ban, tone: "bg-amber-50 text-amber-700", confirm: "Batalkan pertemuan" },
  "close-attendance": { icon: Clock, tone: "bg-amber-50 text-amber-700", confirm: "Tutup absensi" },
  "regenerate-qr": { icon: RefreshCw, tone: "bg-fb-blue-soft text-fb-blue", confirm: "Perbarui QR" },
  "regenerate-token": { icon: KeyRound, tone: "bg-fb-blue-soft text-fb-blue", confirm: "Buat token baru" },
  approve: { icon: Check, tone: "bg-emerald-50 text-emerald-700", confirm: "Setujui izin" },
  reject: { icon: Ban, tone: "bg-rose-50 text-rose-700", confirm: "Tolak izin" },
  important: { icon: AlertTriangle, tone: "bg-amber-50 text-amber-700", confirm: "Lanjutkan" },
};

interface ConfirmDialogProps {
  open: boolean;
  action: ConfirmDialogAction;
  title: string;
  description: string;
  detail?: React.ReactNode;
  consequence?: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
}

/** Keyboard-safe confirmation dialog for irreversible or state-changing actions. */
export function ConfirmDialog({
  open, action, title, description, detail, consequence, confirmLabel,
  onClose, onConfirm, loading = false,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const loadingRef = useRef(loading);
  onCloseRef.current = onClose;
  loadingRef.current = loading;
  const titleId = useId();
  const descriptionId = useId();
  const config = CONFIG[action];
  const Icon = config.icon;

  // Mount/unmount only: the dialog captures the trigger element once, so a
  // re-render (or the loading flag flipping) never steals focus mid-action.
  useEffect(() => {
    if (!open) return;
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = dialogRef.current?.querySelector<HTMLElement>("button:not(:disabled)");
    first?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (loadingRef.current) return;
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = [...(dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
      ) ?? [])];
      if (!nodes.length) return;
      const firstNode = nodes[0];
      const lastNode = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === firstNode) {
        event.preventDefault();
        lastNode.focus();
      } else if (!event.shiftKey && document.activeElement === lastNode) {
        event.preventDefault();
        firstNode.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      triggerRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-fb-ink/55 p-4 backdrop-blur-sm motion-safe:animate-[confirm-fade-in_160ms_ease-out]" role="presentation">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} className="w-full max-w-[480px] rounded-2xl border border-fb-border bg-white p-6 shadow-2xl motion-safe:animate-[confirm-dialog-in_180ms_ease-out]">
        <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${config.tone}`}><Icon className="h-5 w-5" /></div>
        <h2 id={titleId} className="mt-4 text-xl font-bold text-fb-ink">{title}</h2>
        <p id={descriptionId} className="mt-2 text-sm leading-6 text-fb-ink-secondary">{description}</p>
        {detail && <div className="mt-4 rounded-xl border border-fb-border bg-slate-50 px-4 py-3 text-sm text-fb-ink">{detail}</div>}
        {consequence && <p className="mt-3 text-xs leading-5 text-fb-ink-secondary">{consequence}</p>}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button variant="secondary" fullWidth onClick={onClose} disabled={loading}>Batal</Button>
          <Button fullWidth disabled={loading} onClick={() => void onConfirm()} className={action === "delete" || action === "reject" ? "bg-red-700 hover:bg-red-800 active:bg-red-900" : ""}>{loading ? "Memproses..." : (confirmLabel ?? config.confirm)}</Button>
        </div>
      </div>
    </div>
  );
}

"use client";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

export function NavDrawer({
  label,
  onClose,
  children,
  right = false,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  right?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    const dialog = ref.current!;
    const previous = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
      document.body.style.overflow = previous;
    };
  }, []);
  useEffect(() => {
    const desktop = matchMedia(right ? "(min-width:1024px)" : "(min-width:768px)");
    desktop.addEventListener("change", onClose);
    return () => desktop.removeEventListener("change", onClose);
  }, [right, onClose]);
  return (
    <dialog
      ref={ref}
      role="dialog"
      aria-label={label}
      aria-modal="true"
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent text-fb-ink backdrop:bg-fb-ink/35 backdrop:backdrop-blur-sm"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={`h-full w-[85%] max-w-80 bg-white shadow-xl ${right ? "ml-auto" : ""}`}>
        {children}
      </div>
    </dialog>
  );
}

"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { pad2 } from "@/lib/format";

export const HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
export const MINUTES = Array.from({ length: 60 }, (_, i) => pad2(i));
/** Quick minute presets stepped every 5 minutes. */
export const QUICK_MINUTES = Array.from({ length: 12 }, (_, i) => pad2(i * 5));

export function formatTime(hour: number, minute: number): string {
  return `${pad2(hour)}:${pad2(minute)}`;
}

/** Strict HH:mm (24-hour) parser; null for incomplete or impossible values. */
export function parseTime(value: string): { hour: number; minute: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

/** Formats raw typed digits into a HH:mm draft (e.g. "930" -> "09:30"). */
export function formatTimeDraft(input: string): { text: string; complete: boolean } {
  const digits = input.replace(/\D/g, "").slice(0, 4);
  const text = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
  return { text, complete: digits.length === 4 };
}

/**
 * Commits a manual draft on blur. Complete-but-impossible entries (e.g.
 * "25:99") pass through so the field validator can report them, mirroring
 * the old TimeInput24 behaviour.
 */
export function commitTimeDraft(pending: string): string {
  const digits = pending.replace(/\D/g, "");
  if (digits.length === 0) return "";
  if (digits.length === 4) return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  if (digits.length === 3 && Number(digits[0]) <= 2) return `0${digits[0]}:${digits.slice(1)}`;
  return pending;
}

interface TimePicker24Props extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> {
  value: string;
  onChange: (value: string) => void;
}

/**
 * 24-hour HH:mm input with a clock dialog: hour grid (00-23), minute grid
 * (00-59) and 5-minute quick presets. Manual typing still works and never
 * shows AM/PM. Arrow keys move inside a grid (+/- columns for up/down),
 * Home/End jump to first/last, Escape closes and returns focus to the
 * input, and clicking outside closes the popover. The dialog stays inside the viewport on small screens.
 *
 * Usage:
 *   <TimePicker24 id="mtg-start" aria-label="Waktu mulai" value={startTime} onChange={setStartTime} />
 */
export function TimePicker24({
  value,
  onChange,
  className = "",
  disabled,
  ...props
}: TimePicker24Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDialogElement>(null);
  const panelId = useId();

  const shown = draft ?? value;
  const selected = parseTime(value);
  const selectedHour = selected ? pad2(selected.hour) : null;
  const selectedMinute = selected ? pad2(selected.minute) : null;

  const close = useCallback((returnFocus = false) => {
    panelRef.current?.close();
    setOpen(false);
    if (returnFocus) inputRef.current?.focus();
  }, []);

  // Focus the selected hour (or first option) when the dialog opens.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.showModal();
    const target =
      panelRef.current?.querySelector<HTMLButtonElement>('[data-selected="true"]') ??
      panelRef.current?.querySelector<HTMLButtonElement>('[role="group"] button');
    target?.focus();
  }, [open]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { text, complete } = formatTimeDraft(event.target.value);
    setDraft(text);
    if (complete) onChange(text);
  };

  const commit = () => {
    const pending = draft;
    setDraft(null);
    if (pending === null) return;
    onChange(commitTimeDraft(pending));
  };

  const pickHour = (hour: string) => {
    onChange(formatTime(Number(hour), selected?.minute ?? 0));
    setDraft(null);
  };

  const pickMinute = (minute: string) => {
    onChange(formatTime(selected?.hour ?? 0, Number(minute)));
    setDraft(null);
    close(true);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close(true);
    } else if ((event.key === "ArrowDown" || event.key === "Enter") && !open && !disabled) {
      event.preventDefault();
      setOpen(true);
    }
  };

  /** Arrow-key roving focus inside a button grid; `columns` sets the vertical step. */
  const moveFocus = (event: React.KeyboardEvent<HTMLDivElement>, columns: number) => {
    const keys = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    let next = index;
    if (event.key === "ArrowRight") next = index + 1;
    else if (event.key === "ArrowLeft") next = index - 1;
    else if (event.key === "ArrowDown") next = index + columns;
    else if (event.key === "ArrowUp") next = index - columns;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    if (next < 0 || next >= buttons.length) return;
    event.preventDefault();
    buttons[next].focus();
  };

  const optionClass = (isSelected: boolean) =>
    `scroll-mt-18 h-[40px] rounded-[6px] text-[13px] tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-fb-blue ${
      isSelected ? "bg-fb-navy font-bold text-white" : "bg-fb-bg text-fb-ink hover:bg-fb-slate-soft"
    }`;

  return (
    <div className="relative">
      <div className="relative">
        <input
          {...props}
          ref={inputRef}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          maxLength={5}
          placeholder="HH:mm"
          value={shown}
          disabled={disabled}
          onChange={handleChange}
          onBlur={commit}
          onKeyDown={handleInputKeyDown}
          onFocus={() => setDraft(null)}
          aria-controls={panelId}
          className={`h-[44px] w-full rounded-[8px] border border-fb-border bg-white pl-3.5 pr-11 text-[14px] tabular-nums text-fb-ink placeholder:text-fb-ink-secondary transition-colors focus:border-fb-blue focus:outline-none disabled:bg-fb-bg disabled:text-fb-ink-secondary ${className}`}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => (open ? close(true) : setOpen(true))}
          aria-label={open ? "Tutup pilihan waktu" : "Buka pilihan waktu"}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={panelId}
          className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[6px] text-fb-ink-secondary transition-colors hover:bg-fb-slate-soft hover:text-fb-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-fb-blue disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          <Clock className="h-[17px] w-[17px]" strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>

      <p aria-live="polite" className="sr-only">
        {value ? `Waktu dipilih ${value}` : "Waktu belum dipilih"}
      </p>

      {open && (
        <dialog
          ref={panelRef}
          onCancel={() => close(true)}
          onClick={(event) => {
            if (event.target === event.currentTarget) close(true);
          }}
          id={panelId}
          role="dialog"
          aria-modal="true"
          aria-label="Pilih waktu 24 jam"
          className="fixed inset-0 m-auto w-[min(94vw,370px)] max-w-none rounded-2xl bg-white text-fb-ink shadow-xl backdrop:bg-fb-ink/35 backdrop:backdrop-blur-sm"
        >
          <div className="max-h-[85dvh] overflow-y-auto px-4 pb-4">
            <div className="sticky top-0 flex items-center justify-between bg-white py-3">
              <p className="text-[13px] font-bold text-fb-ink">Pilih waktu</p>
              <button
                type="button"
                onClick={() => close(true)}
                className="order-last min-h-11 px-2 text-sm font-semibold text-fb-blue"
              >
                Tutup
              </button>
              <span className="rounded-[6px] bg-fb-slate-soft px-2 py-1 text-[13px] font-bold tabular-nums text-fb-navy">
                {shown || "--:--"}
              </span>
            </div>

            <p
              id={`${panelId}-hour-label`}
              className="mb-1.5 text-[12px] font-bold text-fb-ink-secondary"
            >
              Jam
            </p>
            <div
              role="group"
              aria-labelledby={`${panelId}-hour-label`}
              className="grid grid-cols-6 gap-1"
              onKeyDown={(e) => moveFocus(e, 6)}
            >
              {HOURS.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  data-selected={hour === selectedHour || undefined}
                  aria-pressed={hour === selectedHour}
                  aria-label={`Jam ${hour}`}
                  className={optionClass(hour === selectedHour)}
                  onClick={() => pickHour(hour)}
                >
                  {hour}
                </button>
              ))}
            </div>

            <p
              id={`${panelId}-minute-label`}
              className="mb-1.5 mt-4 text-[12px] font-bold text-fb-ink-secondary"
            >
              Menit
            </p>
            <div
              role="group"
              aria-labelledby={`${panelId}-minute-label`}
              className="grid grid-cols-6 gap-1"
              onKeyDown={(e) => moveFocus(e, 6)}
            >
              {MINUTES.map((minute) => (
                <button
                  key={minute}
                  type="button"
                  data-selected={minute === selectedMinute || undefined}
                  aria-pressed={minute === selectedMinute}
                  aria-label={`Menit ${minute}`}
                  className={optionClass(minute === selectedMinute)}
                  onClick={() => pickMinute(minute)}
                >
                  {minute}
                </button>
              ))}
            </div>

            <p
              id={`${panelId}-quick-label`}
              className="mb-1.5 mt-4 text-[12px] font-bold text-fb-ink-secondary"
            >
              Cepat · tiap 5 menit
            </p>
            <div
              role="group"
              aria-labelledby={`${panelId}-quick-label`}
              className="flex flex-wrap gap-1"
            >
              {QUICK_MINUTES.map((minute) => (
                <button
                  key={minute}
                  type="button"
                  aria-pressed={minute === selectedMinute}
                  aria-label={`Menit ${minute}`}
                  className={`h-[32px] min-w-[40px] flex-1 rounded-full px-2 text-[12.5px] tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-fb-blue ${
                    minute === selectedMinute
                      ? "bg-fb-navy font-bold text-white"
                      : "border border-fb-border bg-white text-fb-ink hover:bg-fb-bg"
                  }`}
                  onClick={() => pickMinute(minute)}
                >
                  {minute}
                </button>
              ))}
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}

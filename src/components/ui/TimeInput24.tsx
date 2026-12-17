"use client";

import React, { useState } from "react";

interface TimeInput24Props
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  value: string;
  onChange: (value: string) => void;
}

/**
 * 24-hour HH:mm input that never shows AM/PM.
 *
 * The OS' native time picker is locale-dependent (many locales force a 12-hour
 * dial), so this plain text input keeps the stored value in HH:mm and formats
 * digits as the admin types. `inputMode="numeric"` gives a numeric keypad on
 * mobile, and arrow keys still move the caret, so it stays keyboard friendly.
 *
 * A complete but impossible entry (e.g. `25:99`) is passed through on purpose:
 * the field-level validator is what reports it, instead of the input silently
 * swallowing the keystrokes.
 */
export function TimeInput24({ value, onChange, className = "", ...props }: TimeInput24Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const digits = event.target.value.replace(/\D/g, "").slice(0, 4);
    const next = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
    setDraft(next);
    if (digits.length === 4) onChange(next);
  };

  const commit = () => {
    const pending = draft;
    setDraft(null);
    if (pending === null) return;
    const digits = pending.replace(/\D/g, "");
    if (digits.length === 0) {
      onChange("");
      return;
    }
    if (digits.length === 4) {
      onChange(`${digits.slice(0, 2)}:${digits.slice(2)}`);
      return;
    }
    // "900" is read as 09:00; anything else stays as typed so the validator
    // can point at it instead of the value disappearing.
    if (digits.length === 3 && Number(digits[0]) <= 2) {
      onChange(`0${digits[0]}:${digits.slice(1)}`);
      return;
    }
    onChange(pending);
  };

  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      spellCheck={false}
      maxLength={5}
      placeholder="HH:mm"
      value={shown}
      onChange={handleChange}
      onBlur={commit}
      className={`h-[44px] w-full rounded-[8px] border border-fb-border bg-white px-3.5 text-[14px] tabular-nums text-fb-ink placeholder:text-fb-ink-secondary transition-colors focus:border-fb-blue focus:outline-none disabled:bg-fb-bg disabled:text-fb-ink-secondary ${className}`}
    />
  );
}

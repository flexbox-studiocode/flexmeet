import React from "react";

export default function AdminLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="h-[31px] w-56 animate-pulse rounded bg-fb-border" />
          <div className="mt-2 h-[14px] w-72 animate-pulse rounded bg-fb-slate-soft" />
        </div>
        <div className="h-[44px] w-40 animate-pulse rounded-[8px] bg-fb-border" />
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-[12px] border border-fb-border bg-white p-5"
          >
            <div className="h-[13px] w-24 animate-pulse rounded bg-fb-slate-soft" />
            <div className="mt-3 h-[28px] w-16 animate-pulse rounded bg-fb-border" />
            <div className="mt-3 h-[12px] w-28 animate-pulse rounded bg-fb-slate-soft" />
          </div>
        ))}
      </section>

      <div className="rounded-[12px] border border-fb-border bg-white p-6">
        <div className="h-[18px] w-40 animate-pulse rounded bg-fb-border" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-[48px] w-full animate-pulse rounded bg-fb-bg"
            />
          ))}
        </div>
      </div>

      <p className="text-center text-[13px] text-fb-ink-secondary">Memuat dashboard…</p>
    </div>
  );
}
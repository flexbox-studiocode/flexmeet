"use client";

import React, { useEffect } from "react";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log a safe diagnostic server/client-side; never render details to the user.
    console.error("[flexmeet] admin segment error:", error.digest ?? error.message);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="w-full max-w-[440px] rounded-[12px] border border-[#d8e2f2] bg-white p-6 text-center">
        <h1 className="text-[20px] font-bold leading-snug text-[#162644]">
          Halaman gagal dimuat
        </h1>
        <p className="mt-2 text-[13px] text-[#4a5d7a]">
          Terjadi kesalahan saat memuat halaman admin. Silakan coba lagi.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-[44px] items-center justify-center rounded-[8px] bg-[#183a71] px-5 text-[14px] font-bold text-white transition-colors hover:bg-[#122d59] cursor-pointer"
          >
            Coba lagi
          </button>
          <a
            href="/admin/dashboard"
            className="inline-flex h-[44px] items-center justify-center rounded-[8px] border border-[#d8e2f2] px-5 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#f3f6fc]"
          >
            Kembali ke dashboard
          </a>
        </div>
      </div>
    </div>
  );
}
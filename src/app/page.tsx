"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { ADMIN_HOME_PATH, MEMBER_HOME_PATH } from "@/lib/auth-routing";

export default function HomePage() {
  const router = useRouter();
  const { hydrated, bootstrapError, retryBootstrap, currentUser } =
    useFlexMeet();
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!hydrated || bootstrapError) return;
    if (!currentUser) {
      router.replace("/login");
    } else if (currentUser.role === "admin") {
      router.replace(ADMIN_HOME_PATH);
    } else {
      router.replace(MEMBER_HOME_PATH);
    }
  }, [hydrated, bootstrapError, currentUser, router]);

  if (hydrated && bootstrapError && !currentUser) {
    const handleRetry = async () => {
      setRetrying(true);
      try {
        await retryBootstrap();
      } finally {
        setRetrying(false);
      }
    };

    return (
      <div className="flex min-h-screen items-center justify-center bg-fb-bg px-4">
        <div className="w-full max-w-[440px] rounded-[12px] border border-fb-border bg-white p-6 text-center">
          <h1 className="text-[20px] font-bold leading-snug text-fb-ink">
            Data gagal dimuat
          </h1>
          <p className="mt-2 text-[13px] text-fb-ink-secondary">{bootstrapError}</p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={handleRetry}
              disabled={retrying}
              className="inline-flex h-[44px] items-center justify-center rounded-[8px] bg-fb-navy px-5 text-[14px] font-bold text-white transition-colors hover:bg-fb-navy-hover disabled:opacity-60 cursor-pointer"
            >
              {retrying ? "Mencoba lagi…" : "Coba lagi"}
            </button>
            <Link
              href="/login"
              className="inline-flex h-[44px] items-center justify-center rounded-[8px] border border-fb-border px-5 text-[14px] font-bold text-fb-ink transition-colors hover:bg-fb-bg"
            >
              Masuk ulang
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-fb-bg">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
    </div>
  );
}

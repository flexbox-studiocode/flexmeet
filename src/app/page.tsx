"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useFlexMeet } from "@/context/FlexMeetContext";

export default function HomePage() {
  const router = useRouter();
  const { hydrated, currentUser } = useFlexMeet();

  useEffect(() => {
    if (!hydrated) return;
    if (!currentUser) {
      router.replace("/login");
    } else if (currentUser.role === "admin") {
      router.replace("/admin/dashboard");
    } else {
      router.replace("/dashboard");
    }
  }, [hydrated, currentUser, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f3f6fc]">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#d8e2f2] border-t-[#183a71]" />
    </div>
  );
}

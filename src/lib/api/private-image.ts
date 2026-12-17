"use client";

import { useEffect, useState } from "react";
import { apiResponse } from "./client";

const protectedPath = /^\/api\/(?:evidence\/[\w-]+|members\/[\w-]+\/avatar)$/;
const photoMime = /^image\/(?:png|jpeg|webp)$/i;

export function isProtectedImagePath(source?: string | null): source is string {
  return Boolean(source && protectedPath.test(source));
}

export async function fetchPrivateImage(source: string, signal?: AbortSignal) {
  if (!protectedPath.test(source)) throw new Error("Alamat gambar tidak valid.");
  const response = await apiResponse(source.slice("/api".length), {
    signal,
    redirect: "error",
    cache: "no-store",
  });
  const blob = await response.blob();
  if (!photoMime.test(blob.type) || !blob.size) throw new Error("Format gambar tidak didukung.");
  return blob;
}

/** Image elements and canvas cannot attach the per-tab bearer themselves. */
export function usePrivateImage(source?: string | null, revision?: string | number) {
  const [loaded, setLoaded] = useState<{ key: string; src: string | null } | null>(null);
  const path = source && protectedPath.test(source) ? source : null;
  const cacheKey = path ? `${path}#${revision ?? ""}` : null;
  useEffect(() => {
    if (!path || !cacheKey) {
      setLoaded(null);
      return;
    }
    const controller = new AbortController();
    let url: string | undefined;
    fetchPrivateImage(path, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setLoaded({ key: cacheKey, src: url });
    }).catch(() => {
      if (!controller.signal.aborted) setLoaded({ key: cacheKey, src: null });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, cacheKey]);

  // Mock data and upload previews already contain the bytes.
  if (source && /^data:image\/(?:png|jpeg|webp);base64,/i.test(source)) {
    return { src: source, loading: false };
  }
  const resolved = loaded?.key === cacheKey;
  return { src: resolved ? loaded?.src ?? null : null, loading: Boolean(path && !resolved) };
}

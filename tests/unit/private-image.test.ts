import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchPrivateImage } from "@/lib/api/private-image";

describe("private photos", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(["/api/evidence/aa-123", "/api/members/member_42/avatar"])(
    "loads %s with the credential of the current tab", async path => {
      vi.stubGlobal("window", {});
      vi.stubGlobal("sessionStorage", { getItem: () => "tab-42" });
      const data = new Uint8Array([0x89, 80, 78, 71]);
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
        new Response(data, { headers: { "content-type": "image/png" } })
      ));
      const signal = new AbortController().signal;
      const blob = await fetchPrivateImage(path, signal);
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining(path), expect.objectContaining({
        signal,
        redirect: "error",
        headers: expect.objectContaining({ Authorization: "Bearer tab-42" }),
      }));
      expect(new Uint8Array(await blob.arrayBuffer())).toEqual(data);
    }
  );

  it("does not forward credentials to arbitrary URLs", async () => {
    vi.stubGlobal("fetch", vi.fn());
    for (const path of ["https://example.test/api/members/a/avatar", "//example.test", "/api/other", "/api/evidence/../admin"]) {
      await expect(fetchPrivateImage(path)).rejects.toThrow();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not treat HTML or a rejected response as an image", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response("<!doctype html>"))
      .mockResolvedValueOnce(new Response("", { status: 403 })));
    await expect(fetchPrivateImage("/api/evidence/abc")).rejects.toThrow();
    await expect(fetchPrivateImage("/api/evidence/abc")).rejects.toMatchObject({ status: 403 });
  });
});

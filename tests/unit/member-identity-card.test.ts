import { describe, expect, it } from "vitest";
import { memberIdentityScene } from "@/lib/card/member-card";
import { ID1_PX_300 } from "@/lib/card/export";
import type { UserAccount } from "@/lib/types";

function makeMember(overrides: Partial<UserAccount> = {}): UserAccount {
  return {
    id: "usr-001",
    name: "Nara Putri",
    email: "nara@example.com",
    role: "member",
    memberCode: "FB-001",
    accountStatus: "active",
    initials: "NP",
    avatarUrl: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function texts(scene: ReturnType<typeof memberIdentityScene>): string[] {
  return scene.elements
    .filter((e) => e.kind === "text")
    .map((e) => (e as { text: string }).text);
}

describe("memberIdentityScene", () => {
  it("memakai dimensi fisik ID-1 landscape", () => {
    const scene = memberIdentityScene(makeMember(), "front");
    expect(scene.width).toBe(ID1_PX_300.width);
    expect(scene.height).toBe(ID1_PX_300.height);
    expect(scene.width).toBeGreaterThan(scene.height);
  });

  it("kartu depan menampilkan nama, kode anggota, label, dan status aktual", () => {
    const scene = memberIdentityScene(makeMember(), "front");
    const t = texts(scene);
    expect(t).toContain("Nara Putri");
    expect(t).toContain("FB-001");
    expect(t).toContain("FlexBox Member");
    expect(t).toContain("Aktif");
  });

  it("kartu belakang menampilkan email, status, dan tanggal terbit", () => {
    const scene = memberIdentityScene(makeMember(), "back");
    const t = texts(scene);
    expect(t).toContain("nara@example.com");
    expect(t).toContain("Aktif");
    expect(t).toContain("Diterbitkan");
  });

  it("memakai avatar aktual sebagai gambar bila tersedia", () => {
    const scene = memberIdentityScene(
      makeMember({ avatarUrl: "/api/members/usr-001/avatar" }),
      "front"
    );
    const image = scene.elements.find(
      (e) => e.kind === "image" && "href" in e && e.href === "/api/members/usr-001/avatar"
    );
    expect(image).toBeTruthy();
  });

  it("tidak membocorkan data sensitif apa pun ke teks kartu", () => {
    const scene = memberIdentityScene(makeMember(), "front");
    const joined = texts(scene).join(" ").toLowerCase();
    expect(joined).not.toContain("password");
    expect(joined).not.toContain("token");
    expect(joined).not.toContain("secret");
  });

  it("tetap render walau tanpa avatar (fallback inisial)", () => {
    const scene = memberIdentityScene(makeMember({ avatarUrl: null }), "front");
    expect(texts(scene)).toContain("NP");
  });
});
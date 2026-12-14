import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../..");
const read = (relative: string) => readFileSync(resolve(root, relative), "utf8");

describe("kebijakan profil mandiri anggota (Task 9)", () => {
  it("navigasi anggota tidak menampilkan tautan Profil", () => {
    const shell = read("src/components/layout/MemberShell.tsx");
    expect(shell).not.toContain('"/profile"');
    expect(shell).not.toContain('label: "Profil"');
  });

  it("navigasi anggota tetap memuat menu yang diwajibkan", () => {
    const shell = read("src/components/layout/MemberShell.tsx");
    for (const label of ["Beranda", "Scan QR", "Input token", "Rekap", "Streak", "Izin"]) {
      expect(shell).toContain(label);
    }
  });

  it("halaman profil lama teralih ke dashboard atau 404", () => {
    const page = read("src/app/(member)/profile/page.tsx");
    expect(page).toMatch(/redirect|notFound/);
  });

  it("halaman ubah kata sandi lama teralih ke dashboard atau 404", () => {
    const page = read("src/app/(member)/profile/password/page.tsx");
    expect(page).toMatch(/redirect|notFound/);
  });

  it("API update profil mandiri ditolak", () => {
    const route = read("src/app/api/member/profile/route.ts");
    expect(route).toContain("403");
    expect(route).not.toContain("db.update(user)");
  });

  it("API ubah kata sandi mandiri anggota ditolak", () => {
    const route = read("src/app/api/auth/change-password/route.ts");
    expect(route).toContain("403");
    expect(route).not.toContain("auth.api.changePassword");
  });

  it("keluar (logout) tetap tersedia di desktop dan mobile", () => {
    const shell = read("src/components/layout/MemberShell.tsx");
    expect(shell).toContain("handleLogout");
    expect(shell).toMatch(/MobileDrawer|Drawer|Sheet|Menu mobile|aria-label="Buka menu"/);
  });
});

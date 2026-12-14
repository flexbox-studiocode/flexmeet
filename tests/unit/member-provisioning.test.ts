import { describe, expect, it } from "vitest";
import { createMemberSchema, emptyToUndefined } from "@/lib/validation";

const base = { name: "Nara Putri", email: "nara@flexbox.local", memberCode: "FB-101" };

describe("createMemberSchema", () => {
  it("menerima undangan tanpa password", () => {
    expect(createMemberSchema.parse({ ...base, provisionMode: "invite" }).provisionMode).toBe("invite");
  });
  it("menolak direct provisioning tanpa password", () => {
    const res = createMemberSchema.safeParse({ ...base, provisionMode: "direct" });
    expect(res.success).toBe(false);
  });
  it("menolak password < 8 karakter", () => {
    const res = createMemberSchema.safeParse({ ...base, provisionMode: "direct", password: "pendek" });
    expect(res.success).toBe(false);
  });
  it("menolak memberCode dengan karakter tidak sah", () => {
    expect(createMemberSchema.safeParse({ ...base, memberCode: "FB 101!" }).success).toBe(false);
  });
  it("provisionMode opsional — pemanggilan lama tanpa mode tetap valid", () => {
    // Tanpa provisionMode, alur undangan (default di route) tetap berlaku.
    expect(createMemberSchema.safeParse(base).success).toBe(true);
  });
  it("menolak memberCode kosong eksplisit", () => {
    expect(createMemberSchema.safeParse({ ...base, memberCode: "" }).success).toBe(false);
  });
  it("menolak memberCode yang hanya berisi spasi", () => {
    expect(createMemberSchema.safeParse({ ...base, memberCode: "   " }).success).toBe(false);
  });
  it("menerima direct provisioning dengan nilai valid", () => {
    const res = createMemberSchema.safeParse({
      ...base,
      provisionMode: "direct",
      password: "rahasia123",
    });
    expect(res.success).toBe(true);
  });
});

describe("emptyToUndefined (transform nilai form)", () => {
  it("mengubah string kosong dan spasi menjadi undefined", () => {
    expect(emptyToUndefined("")).toBeUndefined();
    expect(emptyToUndefined("   ")).toBeUndefined();
  });
  it("mempertahankan nilai kode yang terisi", () => {
    expect(emptyToUndefined("FB-101")).toBe("FB-101");
  });
  it("meneruskan undefined tanpa perubahan", () => {
    expect(emptyToUndefined(undefined)).toBeUndefined();
  });
  it("membuat form tanpa kode anggota lolos skema", () => {
    const res = createMemberSchema.safeParse({
      name: base.name,
      email: base.email,
      memberCode: emptyToUndefined(""),
    });
    expect(res.success).toBe(true);
  });
});

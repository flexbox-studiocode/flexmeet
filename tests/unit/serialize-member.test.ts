import { describe, expect, it } from "vitest";
import { buildUserAccounts } from "@/server/serialize";

describe("buildUserAccounts", () => {
  it("mengisi avatarUrl dari avatarPath dan tidak pernah membocorkan hash", () => {
    const rows = [{
      u: { id: "u1", name: "Nara Putri", email: "n@x.id", role: "member", createdAt: new Date(0), updatedAt: new Date(0) },
      p: { userId: "u1", memberCode: "FB-001", accountStatus: "active", avatarPath: "abc.png" },
    }] as never;
    const [acct] = buildUserAccounts(rows);
    expect(acct.avatarUrl).toBe("/api/members/u1/avatar");
    expect(acct.memberCode).toBe("FB-001");
    expect(Object.keys(acct)).not.toContain("password");
  });

  it("avatarUrl null bila avatarPath kosong", () => {
    const rows = [{
      u: { id: "u2", name: "Budi", email: "b@x.id", role: "member", createdAt: new Date(0), updatedAt: new Date(0) },
      p: { userId: "u2", memberCode: null, accountStatus: "invited", avatarPath: null },
    }] as never;
    expect(buildUserAccounts(rows)[0].avatarUrl).toBeNull();
  });
});

import "server-only";
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "@/lib/db";
import {
  account,
  accountActivationTokens,
  memberProfiles,
  user,
} from "@/lib/db/schema";
import { getInitials } from "@/lib/format";
import { createMemberSchema } from "@/lib/validation";
import type { UserAccount } from "@/lib/types";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { addDays } from "@/server/time";
import { randomToken, hashSecret } from "@/server/crypto";
import { logAudit } from "@/server/audit";

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const dto = await readJson(request, createMemberSchema);
    const email = dto.email.toLowerCase();
    const memberCode = dto.memberCode?.trim() || null;
    const isDirect = (dto.provisionMode ?? "invite") === "direct";
    const db = getDb();

    const [dupe] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
    if (dupe) {
      return NextResponse.json(
        { code: "EMAIL_TAKEN", message: "Email tersebut sudah terdaftar pada akun lain." },
        { status: 409 }
      );
    }

    if (memberCode) {
      // memberCode must be unique case-insensitively, and must not collide
      // with any account's email address.
      const [codeDupe] = await db
        .select({ id: user.id })
        .from(user)
        .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
        .where(
          sql`lower(${user.email}) = lower(${memberCode}) or lower(${memberProfiles.memberCode}) = lower(${memberCode})`
        )
        .limit(1);
      if (codeDupe) {
        throw Errors.conflict(
          "MEMBER_CODE_TAKEN",
          "Kode anggota tersebut sudah digunakan."
        );
      }
    }

    const userId = randomUUID();
    const now = new Date();
    const accountStatus = isDirect ? "active" : "invited";
    // Direct provisioning uses the admin-supplied password; invite issues an
    // unusable placeholder until the member activates their account.
    const passwordHash = isDirect
      ? await hashPassword(dto.password as string)
      : await hashPassword(randomToken(32));
    const activationToken = isDirect ? null : randomToken(32);

    await db.transaction(async (tx) => {
      await tx.insert(user).values({
        id: userId,
        name: dto.name,
        email,
        emailVerified: isDirect,
        role: "member",
        banned: false,
      });
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
      });
      await tx.insert(memberProfiles).values({
        userId,
        memberCode,
        accountStatus,
        createdBy: actor.userId,
      });
      if (activationToken) {
        await tx.insert(accountActivationTokens).values({
          userId,
          tokenHash: hashSecret(activationToken),
          expiresAt: addDays(now, 7),
          createdBy: actor.userId,
        });
      }
    });

    await logAudit({
      actorId: actor.userId,
      action: "member.created",
      entityType: "member",
      entityId: userId,
      targetUserName: dto.name,
      reason: isDirect
        ? "Akun anggota baru dibuat secara langsung dan sudah aktif."
        : "Akun anggota baru dibuat dan tautan aktivasi diterbitkan.",
    });

    const appUrl = process.env.APP_URL || "http://localhost:3000";
    const result: UserAccount & {
      activationToken?: string;
      activationUrl?: string;
    } = {
      id: userId,
      name: dto.name,
      email,
      role: "member",
      memberCode,
      accountStatus,
      initials: getInitials(dto.name),
      avatarUrl: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    if (activationToken) {
      result.activationToken = activationToken;
      result.activationUrl = `${appUrl}/activate?email=${encodeURIComponent(email)}&token=${encodeURIComponent(activationToken)}`;
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

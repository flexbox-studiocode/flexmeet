import "server-only";
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "@/lib/db";
import {
  account,
  accountActivationTokens,
  memberProfiles,
  user,
} from "@/lib/db/schema";
import { getInitials } from "@/lib/format";
import type { UserAccount } from "@/lib/types";
import { requireAdmin, errorResponse, readJson } from "@/server/http";
import { addDays } from "@/server/time";
import { randomToken, hashSecret } from "@/server/crypto";
import { logAudit } from "@/server/audit";

const schema = z.object({
  name: z.string().trim().min(2, "Nama lengkap wajib diisi.").max(120),
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  memberCode: z.string().trim().max(24).optional(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const dto = await readJson(request, schema);
    const email = dto.email.toLowerCase();
    const db = getDb();

    const [dupe] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
    if (dupe) {
      return NextResponse.json(
        { code: "EMAIL_TAKEN", message: "Email tersebut sudah terdaftar pada akun lain." },
        { status: 409 }
      );
    }

    const userId = randomUUID();
    const now = new Date();
    // Unusable placeholder password until the member activates their account.
    const placeholderHash = await hashPassword(randomToken(32));
    const activationToken = randomToken(32);

    await db.transaction(async (tx) => {
      await tx.insert(user).values({
        id: userId,
        name: dto.name,
        email,
        emailVerified: false,
        role: "member",
        banned: false,
      });
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: placeholderHash,
      });
      await tx.insert(memberProfiles).values({
        userId,
        memberCode: dto.memberCode?.trim() || null,
        accountStatus: "invited",
        createdBy: actor.userId,
      });
      await tx.insert(accountActivationTokens).values({
        userId,
        tokenHash: hashSecret(activationToken),
        expiresAt: addDays(now, 7),
        createdBy: actor.userId,
      });
    });

    await logAudit({
      actorId: actor.userId,
      action: "member.created",
      entityType: "member",
      entityId: userId,
      targetUserName: dto.name,
      reason: "Akun anggota baru dibuat dan tautan aktivasi diterbitkan.",
    });

    const appUrl = process.env.APP_URL || "http://localhost:3000";
    const result: UserAccount & { activationToken: string; activationUrl: string } = {
      id: userId,
      name: dto.name,
      email,
      role: "member",
      memberCode: dto.memberCode?.trim() || null,
      accountStatus: "invited",
      initials: getInitials(dto.name),
      avatarUrl: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      activationToken,
      activationUrl: `${appUrl}/activate?email=${encodeURIComponent(email)}&token=${encodeURIComponent(activationToken)}`,
    };

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

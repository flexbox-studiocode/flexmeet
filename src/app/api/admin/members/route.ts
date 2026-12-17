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

interface PgErrorInfo {
  code: string;
  constraint: string | null;
}

/**
 * Ambil kode dan nama constraint PostgreSQL dari error Drizzle yang mungkin
 * dibungkus beberapa lapis (`DrizzleQueryError.cause`).
 */
function pgErrorInfo(err: unknown): PgErrorInfo | null {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (typeof current !== "object" || current === null) return null;
    const candidate = current as {
      code?: unknown;
      constraint_name?: unknown;
      constraint?: unknown;
      cause?: unknown;
    };
    if (typeof candidate.code === "string") {
      const constraint =
        typeof candidate.constraint_name === "string"
          ? candidate.constraint_name
          : typeof candidate.constraint === "string"
            ? candidate.constraint
            : null;
      return { code: candidate.code, constraint };
    }
    current = candidate.cause;
  }
  return null;
}

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const dto = await readJson(request, createMemberSchema);
    const email = dto.email.toLowerCase();
    const memberCode = dto.memberCode?.trim() || null;
    const normalizedCode = memberCode?.toLowerCase() ?? null;
    const isDirect = (dto.provisionMode ?? "invite") === "direct";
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
    const accountStatus = isDirect ? "active" : "invited";
    // Provisioning langsung memakai kata sandi dari admin; alur undangan
    // memakai placeholder sampai anggota mengaktifkan akunnya.
    const passwordHash = isDirect
      ? await hashPassword(dto.password as string)
      : await hashPassword(randomToken(32));
    const activationToken = isDirect ? null : randomToken(32);

    try {
      await db.transaction(async (tx) => {
        if (normalizedCode) {
          // Kunci advisory transaksi per kode (huruf kecil) agar permintaan
          // bersamaan benar-benar berurutan sebelum cek duplikat dan insert.
          await tx.execute(
            sql`select pg_advisory_xact_lock(hashtextextended(${normalizedCode}, 0))`
          );
          // Kode anggota harus unik tanpa membedakan huruf besar/kecil dan
          // tidak boleh bentrok dengan email akun mana pun.
          const [codeDupe] = await tx
            .select({ id: user.id })
            .from(user)
            .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
            .where(
              sql`lower(${user.email}) = ${normalizedCode} or lower(${memberProfiles.memberCode}) = ${normalizedCode}`
            )
            .limit(1);
          if (codeDupe) {
            throw Errors.conflict(
              "MEMBER_CODE_TAKEN",
              "Kode anggota tersebut sudah digunakan."
            );
          }
        }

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
    } catch (err) {
      // Jaring pengaman bila dua transaksi tetap lolos ke constraint unik:
      // petakan pelanggaran 23505 ke 409 yang tepat, bukan 500.
      const pg = pgErrorInfo(err);
      if (pg?.code === "23505") {
        const constraint = pg.constraint ?? "";
        if (constraint.includes("member_profiles_member_code")) {
          throw Errors.conflict(
            "MEMBER_CODE_TAKEN",
            "Kode anggota tersebut sudah digunakan."
          );
        }
        if (constraint.includes("user_email")) {
          throw Errors.conflict(
            "EMAIL_TAKEN",
            "Email tersebut sudah terdaftar pada akun lain."
          );
        }
      }
      throw err;
    }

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

    const appUrl =
      process.env.APP_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000";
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
      archivedAt: null,
    };

    if (activationToken) {
      result.activationToken = activationToken;
      result.activationUrl = `${appUrl}/activate?email=${encodeURIComponent(email)}&token=${encodeURIComponent(activationToken)}`;
    }

    return NextResponse.json(result, {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

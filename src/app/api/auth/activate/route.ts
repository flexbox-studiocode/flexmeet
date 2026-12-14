import "server-only";
import { NextResponse } from "next/server";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { hashPassword } from "better-auth/crypto";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  account,
  accountActivationTokens,
  memberProfiles,
  user,
} from "@/lib/db/schema";
import { getInitials } from "@/lib/format";
import { hashSecret } from "@/server/crypto";
import { cookieHeaderFromSetCookie } from "@/server/http";
import { clientIp, rateLimit } from "@/server/rate-limit";

const schema = z.object({
  email: z.string().trim().email("Email tidak valid."),
  password: z.string().min(8, "Kata sandi baru minimal 8 karakter.").max(128),
  token: z.string().optional(),
});

export async function POST(request: Request): Promise<Response> {
  const ip = clientIp(request);
  if (!rateLimit(`activate:${ip}`, 8, 60_000)) {
    return NextResponse.json(
      { code: "RATE_LIMITED", message: "Terlalu banyak percobaan. Coba lagi nanti." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Body JSON tidak valid." },
      { status: 422 }
    );
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Data tidak valid.",
      },
      { status: 422 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const db = getDb();

  const [row] = await db
    .select({ u: user, p: memberProfiles })
    .from(user)
    .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
    .where(eq(user.email, email))
    .limit(1);

  // Generic error to avoid leaking which emails are registered.
  const invalid = () =>
    NextResponse.json(
      { code: "INVALID_TOKEN", message: "Tautan aktivasi tidak valid atau sudah kedaluwarsa." },
      { status: 400 }
    );

  if (!row?.p) return invalid();
  if (row.p.accountStatus === "suspended") {
    return NextResponse.json(
      { code: "SUSPENDED", message: "SUSPENDED" },
      { status: 403 }
    );
  }
  if (row.p.accountStatus === "active") {
    return NextResponse.json(
      { code: "ALREADY_ACTIVE", message: "Akun sudah aktif. Silakan masuk." },
      { status: 409 }
    );
  }

  // One-time activation requires a valid, unused, unexpired token.
  // The dummy flow link from the admin UI carries no token; in non-production
  // that is allowed so the local demo flow works. Production always requires it.
  const allowTokenless =
    process.env.ALLOW_EMAIL_ONLY_ACTIVATION === "true" &&
    process.env.NODE_ENV !== "production";

  const token = parsed.data.token?.trim();
  if (token) {
    const [tok] = await db
      .select()
      .from(accountActivationTokens)
      .where(
        and(
          eq(accountActivationTokens.userId, row.u.id),
          eq(accountActivationTokens.tokenHash, hashSecret(token)),
          isNull(accountActivationTokens.usedAt),
          gt(accountActivationTokens.expiresAt, new Date())
        )
      )
      .limit(1);
    if (!tok) return invalid();
  } else if (!allowTokenless) {
    return NextResponse.json(
      {
        code: "TOKEN_REQUIRED",
        message: "Tautan aktivasi tidak lengkap. Minta tautan terbaru ke admin.",
      },
      { status: 400 }
    );
  }

  const now = new Date();
  const passwordHash = await hashPassword(parsed.data.password);

  const [existingAccount] = await db
    .select()
    .from(account)
    .where(and(eq(account.userId, row.u.id), eq(account.providerId, "credential")))
    .limit(1);

  if (existingAccount) {
    await db
      .update(account)
      .set({ password: passwordHash, updatedAt: now })
      .where(eq(account.id, existingAccount.id));
  } else {
    await db.insert(account).values({
      id: `cred-${row.u.id}`,
      accountId: row.u.id,
      providerId: "credential",
      userId: row.u.id,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  }

  await db
    .update(memberProfiles)
    .set({ accountStatus: "active", updatedAt: now })
    .where(eq(memberProfiles.userId, row.u.id));

  await db
    .update(accountActivationTokens)
    .set({ usedAt: now })
    .where(eq(accountActivationTokens.userId, row.u.id));

  // Establish a session for the freshly activated member.
  const { headers: signInHeaders } = await auth.api.signInEmail({
    body: { email, password: parsed.data.password },
    returnHeaders: true,
  });
  const session = await auth.api.getSession({
    headers: cookieHeaderFromSetCookie(signInHeaders),
  });

  const res = NextResponse.json({
    user: {
      id: row.u.id,
      name: row.u.name,
      email: row.u.email,
      role: "member" as const,
      memberCode: row.p.memberCode ?? null,
      accountStatus: "active" as const,
      initials: getInitials(row.u.name),
      avatarUrl: row.p.avatarPath ? `/api/members/${row.u.id}/avatar` : null,
      createdAt: row.u.createdAt.toISOString(),
      updatedAt: row.u.updatedAt.toISOString(),
    },
    authenticatedAt: session?.session
      ? new Date(session.session.createdAt).toISOString()
      : now.toISOString(),
  });

  for (const cookie of signInHeaders.getSetCookie()) {
    res.headers.append("set-cookie", cookie);
  }
  return res;
}

import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import type { output, ZodTypeAny } from "zod";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { memberProfiles, user } from "@/lib/db/schema";
import { AppError, Errors } from "./errors";

export { AppError, Errors } from "./errors";

export type ProductRole = "admin" | "member";
export type ProfileStatus = "invited" | "active" | "suspended" | "archived";

export interface Actor {
  userId: string;
  name: string;
  email: string;
  role: ProductRole;
  accountStatus: ProfileStatus;
  memberCode: string | null;
  authenticatedAt: string;
}

export function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

/**
 * Better Auth's `signInEmail({ returnHeaders: true })` returns the session
 * cookies as *response* headers. `getSession` reads them from the request
 * `cookie` header instead, so rebuild one from the set-cookie values.
 */
export function cookieHeaderFromSetCookie(headers: Headers): Headers {
  const cookie = headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");
  return new Headers({ cookie });
}

/**
 * Build the per-tab credential headers for a request: keep the `Authorization`
 * bearer token a tab sends, but drop the shared origin `cookie`.
 *
 * Identity must come from the tab-scoped bearer credential, never from a
 * cookie shared by every tab of the same browser profile — otherwise one tab's
 * login/logout would leak into the others. Public endpoints (sign-in/activate)
 * verify their own freshly-issued cookie separately.
 */
export function tabCredentialHeaders(incoming: Headers): Headers {
  const headers = new Headers(incoming);
  headers.delete("cookie");
  return headers;
}

/**
 * Copy Better Auth's auth response headers onto our own response: the session
 * cookies and the `set-auth-token` bearer token the client stores per tab.
 */
export function forwardAuthHeaders(source: Headers, target: Response): void {
  for (const cookie of source.getSetCookie()) {
    target.headers.append("set-cookie", cookie);
  }
  const token = source.get("set-auth-token");
  if (token) target.headers.set("set-auth-token", token);
}

function pgErrorCode(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const direct = (err as { code?: unknown }).code;
  if (typeof direct === "string") return direct;
  const cause = (err as { cause?: unknown }).cause;
  if (cause && typeof cause === "object") {
    const nested = (cause as { code?: unknown }).code;
    if (typeof nested === "string") return nested;
  }
  return null;
}

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json(
      { code: err.code, message: err.message },
      { status: err.status }
    );
  }
  if (pgErrorCode(err) === "22P02") {
    return NextResponse.json(
      { code: "INVALID_ID", message: "Format ID tidak valid." },
      { status: 400 }
    );
  }
  // Do not leak stack traces or internals to the client.
  console.error("[flexmeet] unhandled error:", err instanceof Error ? err.message : err);
  return NextResponse.json(
    { code: "INTERNAL_ERROR", message: "Terjadi kesalahan pada server." },
    { status: 500 }
  );
}

export function parseWith<S extends ZodTypeAny>(
  schema: S,
  data: unknown
): output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    throw Errors.validation(first?.message ?? "Data tidak valid.");
  }
  return result.data;
}

export async function readJson<S extends ZodTypeAny>(
  request: Request,
  schema: S
): Promise<output<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw Errors.validation("Body JSON tidak valid.");
  }
  return parseWith(schema, body);
}

/**
 * Resolve the authenticated actor from this tab's bearer credential.
 *
 * The cookie header is deliberately dropped so a shared origin cookie can never
 * authenticate a private operation; only the tab's own `Authorization: Bearer`
 * token counts. A brand-new tab sends no token and is treated as a guest.
 */
export async function getActor(request: Request): Promise<Actor> {
  const session = await auth.api.getSession({
    headers: tabCredentialHeaders(request.headers),
  });
  if (!session?.user) throw Errors.unauthorized();

  const db = getDb();
  const [row] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      banned: user.banned,
      accountStatus: memberProfiles.accountStatus,
      memberCode: memberProfiles.memberCode,
    })
    .from(user)
    .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
    .where(eq(user.id, session.user.id))
    .limit(1);

  if (!row) throw Errors.unauthorized();
  if (row.banned) throw Errors.suspended();

  const role: ProductRole = row.role === "admin" ? "admin" : "member";
  const accountStatus = (row.accountStatus ?? "active") as ProfileStatus;

  if (accountStatus === "archived") {
    throw new AppError(
      "ACCOUNT_ARCHIVED",
      "Keanggotaan akun ini sudah diarsipkan.",
      403
    );
  }
  if (accountStatus === "suspended") throw Errors.suspended();
  if (accountStatus === "invited" && role !== "admin") {
    throw new AppError(
      "ACCOUNT_NOT_ACTIVE",
      "Akun belum diaktifkan. Gunakan tautan aktivasi dari admin terlebih dahulu.",
      403
    );
  }

  const createdAt = session.session?.createdAt;
  return {
    userId: row.id,
    name: row.name,
    email: row.email,
    role,
    accountStatus,
    memberCode: row.memberCode ?? null,
    authenticatedAt: createdAt
      ? new Date(createdAt).toISOString()
      : new Date().toISOString(),
  };
}

export async function requireAdmin(request: Request): Promise<Actor> {
  const actor = await getActor(request);
  if (actor.role !== "admin") throw Errors.forbidden("Khusus admin.");
  return actor;
}

export async function requireActive(request: Request): Promise<Actor> {
  return getActor(request);
}

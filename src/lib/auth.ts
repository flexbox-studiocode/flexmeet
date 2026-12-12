import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { getDb, schema } from "./db";

/**
 * Better Auth server instance.
 *
 * - Email + password enabled, public sign-up disabled (accounts are provisioned
 *   by an Admin through a trusted server operation).
 * - Database-backed sessions via the Drizzle PostgreSQL adapter.
 * - Admin plugin provides role + ban fields; product roles are `admin`/`member`.
 */
function resolveBaseUrl(): string {
  return (
    process.env.BETTER_AUTH_URL ||
    process.env.APP_URL ||
    "http://localhost:3000"
  );
}

function trustedOrigins(): string[] {
  const list = new Set<string>([resolveBaseUrl(), "http://localhost:3000"]);
  if (process.env.TRUSTED_ORIGINS) {
    for (const origin of process.env.TRUSTED_ORIGINS.split(",")) {
      const trimmed = origin.trim();
      if (trimmed) list.add(trimmed);
    }
  }
  return [...list];
}

/**
 * Resolve the Better Auth signing secret. Production MUST set BETTER_AUTH_SECRET;
 * the placeholder only prevents `next build` from failing when the variable is
 * absent at compile time.
 */
function resolveSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET || process.env.AUTH_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[flexmeet] BETTER_AUTH_SECRET is required in production. Set it in .env.local."
    );
  }
  console.warn(
    "[flexmeet] BETTER_AUTH_SECRET is not set. Using a development placeholder — set it in .env.local before deploying."
  );
  return "flexmeet-dev-secret-do-not-commit-change-me";
}

export const auth = betterAuth({
  baseURL: resolveBaseUrl(),
  secret: resolveSecret(),
  trustedOrigins: trustedOrigins(),
  database: drizzleAdapter(getDb(), {
    provider: "pg",
    schema,
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
    // BR-01: no public self-registration.
    disableSignUp: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
  advanced: {
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
  },
  plugins: [admin({ adminRoles: ["admin"] })],
});

export type Auth = typeof auth;

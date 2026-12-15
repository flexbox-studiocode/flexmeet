import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { getDb, schema } from "./db";
import { bearer } from "better-auth/plugins/bearer";

/**
 * Better Auth server instance.
 *
 * - Email + password enabled, public sign-up disabled (accounts are provisioned
 *   by an Admin through a trusted server operation).
 * - Database-backed sessions via the Drizzle PostgreSQL adapter.
 * - Admin plugin provides role + ban fields; product roles are `admin`/`member`.
 * - Bearer token plugin enables per-tab session isolation via Authorization header.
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
  if (process.env.NODE_ENV !== "production") {
    list.add("http://127.0.0.1:3000");
    list.add("http://127.0.0.1:3100");
    list.add("http://127.0.0.1:3200");
  }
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
  if (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    throw new Error(
      "[flexmeet] BETTER_AUTH_SECRET is required in production. Set it in .env.local."
    );
  }
  console.warn(
    "[flexmeet] BETTER_AUTH_SECRET is not set. Using a development placeholder — set it in .env.local before deploying."
  );
  return "flexmeet-dev-secret-do-not-commit-change-me";
}

/**
 * Creates a Better Auth instance configured with bearer token support for
 * per-tab session isolation. Each tab stores its session token in sessionStorage
 * and sends it as `Authorization: Bearer <token>` on API requests. The bearer
 * plugin handles the conversion back to a session on the server.
 */
function createAuthInstance() {
  return betterAuth({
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
        secure: resolveBaseUrl().startsWith("https://"),
      },
    },
    plugins: [
      admin({ adminRoles: ["admin"] }),
      bearer({
        // The bearer token is the same signed value as the session cookie; we
        // let Better Auth derive the cookie from the Authorization header.
      }),
    ],
  });
}

type BetterAuthInstance = ReturnType<typeof createAuthInstance>;

let cachedAuth: BetterAuthInstance | null = null;

export function getAuth(): BetterAuthInstance {
  if (!cachedAuth) {
    cachedAuth = createAuthInstance();
  }
  return cachedAuth;
}

export const auth: BetterAuthInstance = new Proxy(
  {} as BetterAuthInstance,
  {
    get(_target, prop, receiver) {
      const instance = getAuth();
      const value = Reflect.get(instance, prop, receiver);
      return typeof value === "function" ? value.bind(instance) : value;
    },
    has(_target, prop) {
      return prop in getAuth();
    },
    ownKeys() {
      return Reflect.ownKeys(getAuth());
    },
    getOwnPropertyDescriptor(_target, prop) {
      return Reflect.getOwnPropertyDescriptor(getAuth(), prop);
    },
  }
);

export type Auth = BetterAuthInstance;
import "server-only";

/**
 * In-memory fixed-window rate limiter.
 *
 * ponytail: single-instance only. Fine for one Coolify container; if we ever
 * scale horizontally, swap this for a shared store (Postgres table or Redis).
 */
type Bucket = { count: number; reset: number };

const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("x-real-ip") || "unknown";
}

/** Best-effort key for a principal (user id when known, else IP). */
export function principalKey(request: Request, userId?: string): string {
  return userId ?? clientIp(request);
}

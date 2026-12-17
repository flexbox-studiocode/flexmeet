import "server-only";
import { auth } from "@/lib/auth";

/** Verify the exact bearer the browser will store, isolated from all cookies. */
export async function issuedSession(response: Headers) {
  const token = response.get("set-auth-token");
  if (!token) return null;
  return auth.api.getSession({
    headers: new Headers({ authorization: `Bearer ${token}` }),
  });
}

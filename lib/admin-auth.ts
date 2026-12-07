import { createHash, createHmac, timingSafeEqual } from "crypto";

import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "end_admin_session";

export function getAdminSecret(): string {
  return process.env.ADMIN_SECRET?.trim() ?? "";
}

export function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD?.trim() ?? "";
}

export function adminAuthConfigured(): boolean {
  return Boolean(getAdminSecret() && getAdminPassword());
}

/** Constant-time comparison via SHA-256 digests (fixed length). */
export function verifyPassword(input: string, expected: string): boolean {
  const a = createHash("sha256").update(input, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function createSessionToken(): string {
  const secret = getAdminSecret();
  if (!secret) throw new Error("ADMIN_SECRET missing");
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = JSON.stringify({ exp });
  const sig = createHmac("sha256", secret).update(payload).digest("hex");
  return `${Buffer.from(payload, "utf8").toString("base64url")}.${sig}`;
}

export function verifySessionToken(token: string): boolean {
  const secret = getAdminSecret();
  if (!secret || !token) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const payloadB64 = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  let payload: string;
  try {
    payload = Buffer.from(payloadB64, "base64url").toString("utf8");
  } catch {
    return false;
  }
  const expectedSig = createHmac("sha256", secret).update(payload).digest("hex");
  try {
    if (!timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expectedSig, "utf8")))
      return false;
  } catch {
    return false;
  }
  try {
    const { exp } = JSON.parse(payload) as { exp?: number };
    return typeof exp === "number" && Date.now() < exp;
  } catch {
    return false;
  }
}

export async function verifyAdminCookie(): Promise<boolean> {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE_NAME)?.value;
  return Boolean(token && verifySessionToken(token));
}

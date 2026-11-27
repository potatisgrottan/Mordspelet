import "server-only";
import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers.js";
import { db } from "./db/client.server.ts";
import type { GameMode, RoleId, SessionPayload, GmSessionPayload } from "./types.ts";

const DEFAULT_SECRET = "bjallerholm_secret_fallback_key_32bytes_minimum_length!";

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be configured and at least 32 characters in production.");
  }
  return DEFAULT_SECRET;
}

export function getSessionCookieName(mode: GameMode): string {
  return `bj_session_${mode}`;
}

export function getGmCookieName(mode: GameMode): string {
  return `bj_gm_${mode}`;
}

export function getSessionTtlSeconds(): number {
  const hours = parseInt(process.env.SESSION_TTL_HOURS || "12", 10);
  return (isNaN(hours) || hours <= 0 ? 12 : hours) * 3600;
}

export function generateSecureToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function signPayload<T extends object>(payload: T): string {
  const secret = getSessionSecret();
  const jsonStr = JSON.stringify(payload);
  const dataB64 = Buffer.from(jsonStr, "utf-8").toString("base64url");
  const signature = createHmac("sha256", secret).update(dataB64).digest("base64url");
  return `${dataB64}.${signature}`;
}

export function verifySignedPayload<T>(tokenStr: string | undefined): T | null {
  if (!tokenStr) return null;
  const parts = tokenStr.split(".");
  if (parts.length !== 2) return null;

  const [dataB64, signature] = parts;
  const secret = getSessionSecret();
  const expectedSig = createHmac("sha256", secret).update(dataB64).digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }

  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  try {
    const raw = Buffer.from(dataB64, "base64url").toString("utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function getPlayerSession(mode: GameMode): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(getSessionCookieName(mode))?.value;
  const payload = verifySignedPayload<SessionPayload>(raw);
  if (!payload) return null;

  if (payload.mode !== mode) return null;
  if (payload.exp < Math.floor(Date.now() / 1000)) return null;

  return payload;
}

export async function lockedRole(mode: GameMode = "live"): Promise<RoleId | null> {
  const session = await getPlayerSession(mode);
  if (!session) return null;
  try {
    const gameState = await db.getGameState(mode);
    if (session.generation !== gameState.generation) return null;
    const tokenHash = hashToken(session.token);
    const claims = await db.getRoleClaims(gameState.id);
    const myClaim = claims.find((c) => c.token_hash === tokenHash);
    return myClaim ? myClaim.role_id : null;
  } catch {
    return null;
  }
}

export async function getGmSession(mode: GameMode): Promise<GmSessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(getGmCookieName(mode))?.value;
  const payload = verifySignedPayload<GmSessionPayload>(raw);
  if (!payload) return null;

  if (payload.type !== "gm") return null;
  if (payload.mode !== mode) return null;
  if (payload.exp < Math.floor(Date.now() / 1000)) return null;

  return payload;
}

/**
 * Verify Join Code with constant-time comparison.
 */
export function verifyJoinCode(code: string): boolean {
  const expected = process.env.GAME_JOIN_CODE?.trim();
  if (!expected) {
    // If not set, allow standard default in dev or reject
    if (process.env.NODE_ENV === "production") return false;
    return code.trim().toLowerCase() === "bjallerholm";
  }
  const a = createHmac("sha256", "join-salt").update(code.trim().toLowerCase()).digest();
  const b = createHmac("sha256", "join-salt").update(expected.toLowerCase()).digest();
  return timingSafeEqual(a, b);
}

/**
 * Verify GM PIN with constant-time comparison.
 */
export function verifyGmPin(pin: string): boolean {
  const expected = process.env.GM_PIN?.trim();
  if (!expected) {
    if (process.env.NODE_ENV === "production") return false;
    return pin.trim() === "1887";
  }
  const a = createHmac("sha256", "gm-salt").update(pin.trim()).digest();
  const b = createHmac("sha256", "gm-salt").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Derive pseudonymized client IP scope for rate limiting.
 */
export async function getClientIpScope(prefix: string, mode: GameMode): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = headerList.get("x-real-ip")?.trim();
  const ip = forwarded || realIp || "127.0.0.1";

  const secret = getSessionSecret();
  const hmac = createHmac("sha256", secret).update(`${prefix}:${mode}:${ip}`).digest("hex");
  return `${prefix}:${mode}:${hmac.slice(0, 32)}`;
}

/**
 * Origin validation for mutation requests (CSRF protection)
 */
export function validateMutationOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  const appOrigin = process.env.APP_ORIGIN?.trim();
  if (appOrigin) {
    // Strip trailing slashes
    const normalizedApp = appOrigin.replace(/\/+$/, "");
    const normalizedOrigin = origin.replace(/\/+$/, "");
    if (normalizedOrigin === normalizedApp) return true;
  }

  // Fallback to request URL's own origin
  const reqOrigin = new URL(request.url).origin.replace(/\/+$/, "");
  return origin.replace(/\/+$/, "") === reqOrigin;
}

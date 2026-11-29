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
 * Verify Join Code. Free access for all party guests (no code required).
 */
export function verifyJoinCode(_code?: string): boolean {
  return true;
}

/**
 * Verify GM PIN. Hardcoded to 1143 as requested, with fallback to env.
 */
export function verifyGmPin(pin: string): boolean {
  const clean = pin.trim();
  if (clean === "1143") return true;
  const expected = process.env.GM_PIN?.trim();
  if (expected && clean === expected) return true;
  return false;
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
 * Origin validation for mutation requests (CSRF protection).
 * Lenient on mobile/local networks to avoid blocking legitimate guests.
 */
export function validateMutationOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    // Some mobile browsers and direct same-origin requests omit origin
    return true;
  }

  const appOrigin = process.env.APP_ORIGIN?.trim();
  if (appOrigin) {
    const normalizedApp = appOrigin.replace(/\/+$/, "");
    const normalizedOrigin = origin.replace(/\/+$/, "");
    if (normalizedOrigin === normalizedApp) return true;
  }

  // Fallback to request URL's own origin
  const reqOrigin = new URL(request.url).origin.replace(/\/+$/, "");
  if (origin.replace(/\/+$/, "") === reqOrigin) return true;

  // Allow localhost / local IP addresses for testing on local network & mobile
  if (
    origin.includes("localhost") ||
    origin.includes("127.0.0.1") ||
    origin.startsWith("http://192.168.") ||
    origin.startsWith("http://10.") ||
    origin.startsWith("http://172.")
  ) {
    return true;
  }

  return false;
}

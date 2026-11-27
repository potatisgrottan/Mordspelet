import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  generateSecureToken,
  signPayload,
  verifyJoinCode,
  getClientIpScope,
  getSessionCookieName,
  getSessionTtlSeconds,
  validateMutationOrigin,
} from "@/lib/session.server";
import { db, isAllowedGameMode } from "@/lib/db/client.server";
import { noStoreJson } from "@/lib/api-guards.server";
import type { GameMode, SessionPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode: modeParam } = await params;
  if (!isAllowedGameMode(modeParam)) {
    return noStoreJson({ error: "Ogiltigt spelläge." }, { status: 400 });
  }
  const mode = modeParam as GameMode;

  if (!validateMutationOrigin(request)) {
    return noStoreJson({ error: "Ogiltigt ursprung." }, { status: 403 });
  }

  // Rate limit: 15 attempts / min per IP
  const scope = await getClientIpScope("join", mode);
  const allowed = await db.takeLoginAttempt(scope, 15, 60);
  if (!allowed) {
    return noStoreJson(
      { error: "För många inloggningsförsök. Vänta en stund." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "Ogiltigt format." }, { status: 400 });
  }

  const { code } = (body || {}) as { code?: string };
  if (!code || typeof code !== "string" || !verifyJoinCode(code)) {
    return noStoreJson({ error: "Fel inträdeskod." }, { status: 401 });
  }

  const gameState = await db.getGameState(mode);
  const token = generateSecureToken();
  const ttl = getSessionTtlSeconds();
  const exp = Math.floor(Date.now() / 1000) + ttl;

  const payload: SessionPayload = {
    token,
    type: "guest",
    mode,
    gameId: gameState.id,
    generation: gameState.generation,
    exp,
  };

  const signed = signPayload(payload);
  const cookieStore = await cookies();
  cookieStore.set(getSessionCookieName(mode), signed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ttl,
  });

  return noStoreJson({ ok: true, mode });
}

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  signPayload,
  verifyGmPin,
  getClientIpScope,
  getGmCookieName,
  getSessionTtlSeconds,
  validateMutationOrigin,
} from "@/lib/session.server";
import { db, isAllowedGameMode } from "@/lib/db/client.server";
import { noStoreJson } from "@/lib/api-guards.server";
import type { GameMode, GmSessionPayload } from "@/lib/types";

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

  // Rate limit: 5 attempts / min per IP, 30 global
  const scopeIp = await getClientIpScope("gm-pin", mode);
  const allowedIp = await db.takeLoginAttempt(scopeIp, 5, 60);
  const allowedGlobal = await db.takeLoginAttempt(`gm-pin:global:${mode}`, 30, 60);

  if (!allowedIp || !allowedGlobal) {
    return noStoreJson(
      { error: "För många försök med spelledarkod. Vänta en stund." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "Ogiltigt format." }, { status: 400 });
  }

  const { pin } = (body || {}) as { pin?: string };
  if (!pin || typeof pin !== "string" || !verifyGmPin(pin)) {
    return noStoreJson({ error: "Fel spelledarkod (PIN)." }, { status: 401 });
  }

  const gameState = await db.getGameState(mode);
  const ttl = getSessionTtlSeconds();
  const exp = Math.floor(Date.now() / 1000) + ttl;

  const payload: GmSessionPayload = {
    type: "gm",
    mode,
    gameId: gameState.id,
    generation: gameState.generation,
    exp,
  };

  const signed = signPayload(payload);
  const cookieStore = await cookies();
  cookieStore.set(getGmCookieName(mode), signed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ttl,
  });

  return noStoreJson({ ok: true, mode });
}

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  generateSecureToken,
  signPayload,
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

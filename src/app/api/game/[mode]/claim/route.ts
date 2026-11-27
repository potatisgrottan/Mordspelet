import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  signPayload,
  getSessionCookieName,
  getSessionTtlSeconds,
} from "@/lib/session.server";
import { requirePlayer, noStoreJson } from "@/lib/api-guards.server";
import { db, mapDatabaseError } from "@/lib/db/client.server";
import { isValidRoleId } from "@/lib/server-data/game-data";
import type { RoleId, SessionPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode: modeParam } = await params;
  const auth = await requirePlayer(modeParam, request);
  if (auth instanceof NextResponse) return auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "Ogiltig förfrågan." }, { status: 400 });
  }

  const { roleId } = (body || {}) as { roleId?: string };
  if (!roleId || !isValidRoleId(roleId)) {
    return noStoreJson({ error: "Ogiltigt roll-ID." }, { status: 400 });
  }

  try {
    const claimedRole = await db.claim(
      auth.gameId,
      auth.generation,
      roleId as RoleId,
      auth.tokenHash
    );

    // Update cookie with active claimed role
    const ttl = getSessionTtlSeconds();
    const updatedPayload: SessionPayload = {
      ...auth.session,
      type: "player",
      roleId: claimedRole as RoleId,
      exp: Math.floor(Date.now() / 1000) + ttl,
    };

    const cookieStore = await cookies();
    cookieStore.set(getSessionCookieName(auth.mode), signPayload(updatedPayload), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ttl,
    });

    // Notify realtime listeners
    const state = await db.getGameState(auth.mode);
    await db.broadcastChange(state.signal_topic, state.revision);

    return noStoreJson({ ok: true, roleId: claimedRole });
  } catch (err) {
    const { status, message } = mapDatabaseError(err);
    return noStoreJson({ error: message }, { status });
  }
}

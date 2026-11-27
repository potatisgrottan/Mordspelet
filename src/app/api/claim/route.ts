import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  signPayload,
  getSessionCookieName,
  getSessionTtlSeconds,
  generateSecureToken,
  hashToken,
  validateMutationOrigin,
} from "@/lib/session.server";
import { db } from "@/lib/db/client.server";
import { normalizeToRoleId } from "@/lib/roles-public";
import { noStoreJson } from "@/lib/api-guards.server";
import type { RoleId, SessionPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!validateMutationOrigin(request)) {
    return noStoreJson({ error: "Ogiltigt ursprung." }, { status: 403 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return noStoreJson({ error: "Ogiltig förfrågan." }, { status: 400 });
  }

  const { slug, roleId: rawRoleId } = (raw || {}) as {
    slug?: string;
    roleId?: string;
  };

  const targetId = normalizeToRoleId(rawRoleId || slug || "");
  if (!targetId) {
    return noStoreJson({ error: "Okänd roll." }, { status: 400 });
  }

  const mode = "live";
  const gameState = await db.getGameState(mode);
  const cookieStore = await cookies();
  const existingCookie = cookieStore.get(getSessionCookieName(mode))?.value;

  const { verifySignedPayload } = await import("@/lib/session.server");
  let session = verifySignedPayload<SessionPayload>(existingCookie);

  if (!session || session.generation !== gameState.generation) {
    // Create new guest session token
    const token = generateSecureToken();
    const ttl = getSessionTtlSeconds();
    session = {
      token,
      type: "guest",
      mode,
      gameId: gameState.id,
      generation: gameState.generation,
      exp: Math.floor(Date.now() / 1000) + ttl,
    };
  }

  const tokenHash = hashToken(session.token);

  try {
    const claimedRole = await db.claim(
      gameState.id,
      gameState.generation,
      targetId as RoleId,
      tokenHash
    );

    const ttl = getSessionTtlSeconds();
    session.type = "player";
    session.roleId = claimedRole as RoleId;
    session.exp = Math.floor(Date.now() / 1000) + ttl;

    cookieStore.set(getSessionCookieName(mode), signPayload(session), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ttl,
    });

    await db.broadcastChange(gameState.signal_topic, gameState.revision);

    return noStoreJson({ ok: true, slug: claimedRole, roleId: claimedRole });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("ROLE_TAKEN")) {
      return noStoreJson(
        { error: "Denna roll har just valts av en annan gäst." },
        { status: 409 }
      );
    }
    if (msg.includes("ALREADY_CLAIMED")) {
      return noStoreJson(
        { error: "Den här enheten har redan låst en annan roll." },
        { status: 409 }
      );
    }
    return noStoreJson({ error: "Kunde inte låsa rollen." }, { status: 400 });
  }
}

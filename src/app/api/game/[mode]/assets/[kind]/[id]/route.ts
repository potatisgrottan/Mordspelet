import { NextResponse } from "next/server";
import fs from "node:fs";
import { getPlayerSession, getGmSession } from "@/lib/session.server";
import { db, isAllowedGameMode } from "@/lib/db/client.server";
import { resolveAssetPath } from "@/lib/server-data/game-data";
import type { GameMode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ mode: string; kind: string; id: string }> }
) {
  const { mode: modeParam, kind, id } = await params;
  if (!isAllowedGameMode(modeParam)) {
    return new NextResponse("Not Found", { status: 404 });
  }
  const mode = modeParam as GameMode;

  const playerSession = await getPlayerSession(mode);
  const gmSession = await getGmSession(mode);

  if (!playerSession && !gmSession) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  // Permission rules
  if (kind === "image" && id === "fyndbild") {
    // Fyndbild is only visible if L01 is revealed or user is GM
    if (!gmSession) {
      const gameState = await db.getGameState(mode);
      const statuses = await db.getClueStatuses(gameState.id);
      const isL01Revealed = statuses.some((s) => s.clue_id === "L01" && s.revealed);
      if (!isL01Revealed) {
        return new NextResponse("Not Found", { status: 404 });
      }
    }
  } else if (kind === "gm") {
    // Secret GM assets: visible only to GM, or Santa portraits if final is revealed
    if (!gmSession) {
      const gameState = await db.getGameState(mode);
      if (!gameState.final_revealed || id === "karta-hemlig") {
        return new NextResponse("Not Found", { status: 404 });
      }
    }
  } else if (kind !== "portrait" && kind !== "image") {
    return new NextResponse("Not Found", { status: 404 });
  }

  const resolved = resolveAssetPath(kind, id);
  if (!resolved || !fs.existsSync(resolved.filePath)) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const fileBuffer = fs.readFileSync(resolved.filePath);
  return new NextResponse(fileBuffer, {
    status: 200,
    headers: {
      "Content-Type": resolved.contentType,
      "Cache-Control": "private, no-store, max-age=0, must-revalidate",
      "Pragma": "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

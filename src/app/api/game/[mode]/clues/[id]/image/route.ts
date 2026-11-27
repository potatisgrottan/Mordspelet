import { NextResponse } from "next/server";
import fs from "node:fs";
import { getPlayerSession, getGmSession } from "@/lib/session.server";
import { db, isAllowedGameMode } from "@/lib/db/client.server";
import { isValidClueId, resolveAssetPath } from "@/lib/server-data/game-data";
import type { GameMode, ClueId } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ mode: string; id: string }> }
) {
  const { mode: modeParam, id: clueId } = await params;
  if (!isAllowedGameMode(modeParam) || !isValidClueId(clueId)) {
    return new NextResponse("Not Found", { status: 404 });
  }
  const mode = modeParam as GameMode;

  const playerSession = await getPlayerSession(mode);
  const gmSession = await getGmSession(mode);

  if (!playerSession && !gmSession) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  if (!gmSession) {
    // Verify clue is currently revealed
    const gameState = await db.getGameState(mode);
    const statuses = await db.getClueStatuses(gameState.id);
    const isRevealed = statuses.some((s) => s.clue_id === clueId && s.revealed);
    if (!isRevealed) {
      return new NextResponse("Not Found", { status: 404 });
    }
  }

  const resolved = resolveAssetPath("clue", clueId);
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

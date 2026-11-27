import "server-only";
import { isSupabaseConfigured, supabaseStore } from "./supabase.server.ts";
import { mockStore, type GameStateRecord, type RoleClaimRecord, type ClueStatusRecord, type VotingRoundRecord } from "./mock-store.server.ts";
import type { GameMode, RoleId, ClueId } from "../types.ts";

export function isAllowedGameMode(mode: string): mode is GameMode {
  const allowed = (process.env.ALLOWED_GAME_MODES || "live,test")
    .split(",")
    .map((s) => s.trim().toLowerCase());
  return (mode === "live" || mode === "test") && allowed.includes(mode);
}

export const db = {
  async getGameState(mode: GameMode): Promise<GameStateRecord> {
    if (isSupabaseConfigured()) {
      return supabaseStore.getGameState(mode);
    }
    return mockStore.getGameState(mode);
  },

  async getGameStateById(gameId: string): Promise<GameStateRecord | null> {
    if (isSupabaseConfigured()) {
      return supabaseStore.getGameStateById(gameId);
    }
    return mockStore.getGameStateById(gameId);
  },

  async getRoleClaims(gameId: string): Promise<RoleClaimRecord[]> {
    if (isSupabaseConfigured()) {
      return supabaseStore.getRoleClaims(gameId);
    }
    return mockStore.getRoleClaims(gameId);
  },

  async getClueStatuses(gameId: string): Promise<ClueStatusRecord[]> {
    if (isSupabaseConfigured()) {
      return supabaseStore.getClueStatuses(gameId);
    }
    return mockStore.getClueStatuses(gameId);
  },

  async getVotingRounds(gameId: string): Promise<VotingRoundRecord[]> {
    if (isSupabaseConfigured()) {
      return supabaseStore.getVotingRounds(gameId);
    }
    return mockStore.getVotingRounds(gameId);
  },

  async hasVoted(roundId: string, voterRoleId: RoleId): Promise<boolean> {
    if (isSupabaseConfigured()) {
      return supabaseStore.hasVoted(roundId, voterRoleId);
    }
    return mockStore.hasVoted(roundId, voterRoleId);
  },

  async claim(
    gameId: string,
    generation: number,
    roleId: RoleId,
    tokenHash: string
  ): Promise<string> {
    if (isSupabaseConfigured()) {
      return supabaseStore.claim(gameId, generation, roleId, tokenHash);
    }
    return mockStore.claim(gameId, generation, roleId, tokenHash);
  },

  async releaseRole(
    gameId: string,
    generation: number,
    roleId: RoleId
  ): Promise<void> {
    if (isSupabaseConfigured()) {
      return supabaseStore.releaseRole(gameId, generation, roleId);
    }
    return mockStore.releaseRole(gameId, generation, roleId);
  },

  async setClue(
    gameId: string,
    generation: number,
    clueId: ClueId,
    revealed: boolean
  ): Promise<void> {
    if (isSupabaseConfigured()) {
      return supabaseStore.setClue(gameId, generation, clueId, revealed);
    }
    return mockStore.setClue(gameId, generation, clueId, revealed);
  },

  async setAct(gameId: string, generation: number, act: number): Promise<void> {
    if (isSupabaseConfigured()) {
      return supabaseStore.setAct(gameId, generation, act);
    }
    return mockStore.setAct(gameId, generation, act);
  },

  async tally(gameId: string, roundId: string) {
    if (isSupabaseConfigured()) {
      return supabaseStore.tally(gameId, roundId);
    }
    return mockStore.tally(gameId, roundId);
  },

  async openRound(
    gameId: string,
    generation: number,
    candidates: RoleId[],
    eligible?: RoleId[],
    parentId?: string | null
  ): Promise<string> {
    if (isSupabaseConfigured()) {
      return supabaseStore.openRound(gameId, generation, candidates, eligible, parentId);
    }
    return mockStore.openRound(gameId, generation, candidates, eligible, parentId);
  },

  async castVote(
    gameId: string,
    generation: number,
    roundId: string,
    tokenHash: string,
    choices: RoleId[]
  ): Promise<"accepted" | "already_accepted"> {
    if (isSupabaseConfigured()) {
      return supabaseStore.castVote(gameId, generation, roundId, tokenHash, choices);
    }
    return mockStore.castVote(gameId, generation, roundId, tokenHash, choices);
  },

  async closeRound(
    gameId: string,
    generation: number,
    roundId: string,
    allowIncomplete = false
  ): Promise<void> {
    if (isSupabaseConfigured()) {
      return supabaseStore.closeRound(gameId, generation, roundId, allowIncomplete);
    }
    return mockStore.closeRound(gameId, generation, roundId, allowIncomplete);
  },

  async publishRound(
    gameId: string,
    generation: number,
    roundId: string | null
  ): Promise<void> {
    if (isSupabaseConfigured()) {
      return supabaseStore.publishRound(gameId, generation, roundId);
    }
    return mockStore.publishRound(gameId, generation, roundId);
  },

  async lockAccusation(
    gameId: string,
    generation: number,
    choices: RoleId[]
  ): Promise<void> {
    if (isSupabaseConfigured()) {
      return supabaseStore.lockAccusation(gameId, generation, choices);
    }
    return mockStore.lockAccusation(gameId, generation, choices);
  },

  async unlockAccusation(gameId: string, generation: number): Promise<void> {
    if (isSupabaseConfigured()) {
      return supabaseStore.unlockAccusation(gameId, generation);
    }
    return mockStore.unlockAccusation(gameId, generation);
  },

  async revealFinal(gameId: string, generation: number): Promise<void> {
    if (isSupabaseConfigured()) {
      return supabaseStore.revealFinal(gameId, generation);
    }
    return mockStore.revealFinal(gameId, generation);
  },

  async resetGame(gameId: string, generation: number): Promise<number> {
    if (isSupabaseConfigured()) {
      return supabaseStore.resetGame(gameId, generation);
    }
    return mockStore.resetGame(gameId, generation);
  },

  async takeLoginAttempt(
    scope: string,
    limit: number,
    seconds: number
  ): Promise<boolean> {
    if (isSupabaseConfigured()) {
      return supabaseStore.takeLoginAttempt(scope, limit, seconds);
    }
    return mockStore.takeLoginAttempt(scope, limit, seconds);
  },

  /**
   * Broadcast change signal to Supabase Realtime (if configured).
   * Payload contains only { changed: true, revision: number } - no secrets or user data.
   */
  async broadcastChange(signalTopic: string, revision: number): Promise<void> {
    if (process.env.REALTIME_ENABLED === "false" || !isSupabaseConfigured()) {
      return;
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const key =
      process.env.SUPABASE_SECRET_KEY?.trim() ||
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || !key) return;

    try {
      // Official Supabase Realtime Broadcast REST endpoint
      const endpoint = `${url}/rest/v1/realtime/broadcast`;
      await fetch(endpoint, {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          topic: `bj:${signalTopic}`,
          event: "changed",
          payload: { changed: true, revision },
        }),
      });
    } catch {
      // Non-blocking: DB mutation succeeded, client polling handles recovery
    }
  },
};

/**
 * Maps known database error messages to HTTP status and friendly Swedish descriptions.
 */
export function mapDatabaseError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);

  if (msg.includes("STALE_SESSION")) {
    return { status: 409, message: "Spelet har uppdaterats eller startats om. Logga in igen." };
  }
  if (msg.includes("ROLE_TAKEN")) {
    return { status: 409, message: "Denna roll har just valts av en annan gäst." };
  }
  if (msg.includes("ALREADY_CLAIMED")) {
    return { status: 409, message: "Den här enheten har redan låst en annan roll." };
  }
  if (msg.includes("GAME_LOCKED")) {
    return { status: 403, message: "Spelet är låst för nya rollval." };
  }
  if (msg.includes("NO_ROLE_SESSION")) {
    return { status: 403, message: "Du saknar en aktiv roll i spelet." };
  }
  if (msg.includes("NOT_ELIGIBLE")) {
    return { status: 403, message: "Din roll är inte röstberättigad i denna omgång." };
  }
  if (msg.includes("INVALID_BALLOT")) {
    return { status: 422, message: "Ogiltig röstsedel. Kontrollera dina val (du kan inte rösta på din egen roll)." };
  }
  if (msg.includes("BALLOT_LOCKED")) {
    return { status: 409, message: "Din röstsedel är redan låst och kan inte ändras." };
  }
  if (msg.includes("ROUND_CLOSED")) {
    return { status: 409, message: "Omröstningen är stängd." };
  }
  if (msg.includes("PENDING_VOTES")) {
    return { status: 409, message: "Alla röstberättigade har inte röstat än. Bekräfta om du vill stänga ändå." };
  }
  if (msg.includes("ROUND_ALREADY_OPEN")) {
    return { status: 409, message: "Det finns redan en öppen röstomgång." };
  }
  if (msg.includes("ROUND_NOT_PUBLISHABLE")) {
    return { status: 409, message: "Röstomgången kan inte publiceras förrän den är stängd." };
  }
  if (msg.includes("NOT_POSITIVE_TIE")) {
    return { status: 422, message: "Skiljeomröstning kräver att kandidaterna har samma positiva röstetal." };
  }
  if (msg.includes("INCOMPLETE_TIE_GROUP")) {
    return { status: 422, message: "Alla kandidater med samma röstetal måste ingå i skiljeomröstningen." };
  }
  if (msg.includes("FINAL_NOT_READY")) {
    return { status: 409, message: "Alla röstomgångar måste vara stängda innan slutanklagelsen kan låsas." };
  }
  if (msg.includes("FINAL_ALREADY_REVEALED")) {
    return { status: 409, message: "Finalen är redan avslöjad." };
  }
  if (msg.includes("FINAL_NOT_LOCKED")) {
    return { status: 409, message: "Slutanklagelsen måste låsas innan finalen kan avslöjas." };
  }

  return { status: 500, message: "Ett internt serverfel uppstod. Försök igen." };
}

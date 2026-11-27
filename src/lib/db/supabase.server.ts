import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { GameMode, RoleId, ClueId } from "../types.ts";
import type {
  GameStateRecord,
  RoleClaimRecord,
  ClueStatusRecord,
  VotingRoundRecord,
} from "./mock-store.server.ts";

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key || url.includes("YOUR_PROJECT_REF") || key.includes("REPLACE_ME")) {
    return null;
  }
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

let clientInstance: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (clientInstance) return clientInstance;
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error("Supabase is not configured.");
  clientInstance = createClient(cfg.url, cfg.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return clientInstance;
}

export const supabaseStore = {
  async getGameState(mode: GameMode): Promise<GameStateRecord> {
    const sb = getClient();
    const { data, error } = await sb
      .from("bj_game_state")
      .select("*")
      .eq("mode", mode)
      .single();
    if (error || !data) throw new Error(error?.message || "Game state not found");
    return data as GameStateRecord;
  },

  async getGameStateById(gameId: string): Promise<GameStateRecord | null> {
    const sb = getClient();
    const { data, error } = await sb
      .from("bj_game_state")
      .select("*")
      .eq("id", gameId)
      .single();
    if (error || !data) return null;
    return data as GameStateRecord;
  },

  async getRoleClaims(gameId: string): Promise<RoleClaimRecord[]> {
    const sb = getClient();
    const { data, error } = await sb
      .from("bj_role_claims")
      .select("game_id, role_id, token_hash, claimed_at")
      .eq("game_id", gameId);
    if (error) throw new Error(error.message);
    return (data || []) as RoleClaimRecord[];
  },

  async getClueStatuses(gameId: string): Promise<ClueStatusRecord[]> {
    const sb = getClient();
    const { data, error } = await sb
      .from("bj_clue_status")
      .select("game_id, clue_id, revealed, changed_at")
      .eq("game_id", gameId);
    if (error) throw new Error(error.message);
    return (data || []) as ClueStatusRecord[];
  },

  async getVotingRounds(gameId: string): Promise<VotingRoundRecord[]> {
    const sb = getClient();
    const { data, error } = await sb
      .from("bj_voting_rounds")
      .select("*")
      .eq("game_id", gameId)
      .order("round_no", { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []) as VotingRoundRecord[];
  },

  async hasVoted(roundId: string, voterRoleId: RoleId): Promise<boolean> {
    const sb = getClient();
    const { count, error } = await sb
      .from("bj_votes")
      .select("*", { count: "exact", head: true })
      .eq("round_id", roundId)
      .eq("voter_role_id", voterRoleId);
    if (error) return false;
    return (count || 0) > 0;
  },

  async claim(
    gameId: string,
    generation: number,
    roleId: RoleId,
    tokenHash: string
  ): Promise<string> {
    const sb = getClient();
    const { data, error } = await sb.rpc("bj_claim", {
      p_game: gameId,
      p_generation: generation,
      p_role: roleId,
      p_hash: tokenHash,
    });
    if (error) throw new Error(error.message);
    return data as string;
  },

  async releaseRole(
    gameId: string,
    generation: number,
    roleId: RoleId
  ): Promise<void> {
    const sb = getClient();
    const { error } = await sb.rpc("bj_release_role", {
      p_game: gameId,
      p_generation: generation,
      p_role: roleId,
    });
    if (error) throw new Error(error.message);
  },

  async setClue(
    gameId: string,
    generation: number,
    clueId: ClueId,
    revealed: boolean
  ): Promise<void> {
    const sb = getClient();
    const { error } = await sb.rpc("bj_set_clue", {
      p_game: gameId,
      p_generation: generation,
      p_clue: clueId,
      p_revealed: revealed,
    });
    if (error) throw new Error(error.message);
  },

  async setAct(gameId: string, generation: number, act: number): Promise<void> {
    const sb = getClient();
    const { error } = await sb.rpc("bj_set_act", {
      p_game: gameId,
      p_generation: generation,
      p_act: act,
    });
    if (error) throw new Error(error.message);
  },

  async tally(gameId: string, roundId: string) {
    const sb = getClient();
    const { data, error } = await sb.rpc("bj_tally", {
      p_game: gameId,
      p_round: roundId,
    });
    if (error) throw new Error(error.message);
    return data as {
      roundId: string;
      roundNo: number;
      closed: boolean;
      submitted: number;
      eligible: number;
      counts: { candidateId: RoleId; count: number }[];
    };
  },

  async openRound(
    gameId: string,
    generation: number,
    candidates: RoleId[],
    eligible?: RoleId[],
    parentId?: string | null
  ): Promise<string> {
    const sb = getClient();
    const { data, error } = await sb.rpc("bj_open_round", {
      p_game: gameId,
      p_generation: generation,
      p_candidates: candidates,
      p_eligible: eligible || null,
      p_parent: parentId || null,
    });
    if (error) throw new Error(error.message);
    return data as string;
  },

  async castVote(
    gameId: string,
    generation: number,
    roundId: string,
    tokenHash: string,
    choices: RoleId[]
  ): Promise<"accepted" | "already_accepted"> {
    const sb = getClient();
    const { data, error } = await sb.rpc("bj_cast_vote", {
      p_game: gameId,
      p_generation: generation,
      p_round: roundId,
      p_hash: tokenHash,
      p_choices: choices,
    });
    if (error) throw new Error(error.message);
    return data as "accepted" | "already_accepted";
  },

  async closeRound(
    gameId: string,
    generation: number,
    roundId: string,
    allowIncomplete = false
  ): Promise<void> {
    const sb = getClient();
    const { error } = await sb.rpc("bj_close_round", {
      p_game: gameId,
      p_generation: generation,
      p_round: roundId,
      p_allow_incomplete: allowIncomplete,
    });
    if (error) throw new Error(error.message);
  },

  async publishRound(
    gameId: string,
    generation: number,
    roundId: string | null
  ): Promise<void> {
    const sb = getClient();
    const { error } = await sb.rpc("bj_publish_round", {
      p_game: gameId,
      p_generation: generation,
      p_round: roundId,
    });
    if (error) throw new Error(error.message);
  },

  async lockAccusation(
    gameId: string,
    generation: number,
    choices: RoleId[]
  ): Promise<void> {
    const sb = getClient();
    const { error } = await sb.rpc("bj_lock_accusation", {
      p_game: gameId,
      p_generation: generation,
      p_choices: choices,
    });
    if (error) throw new Error(error.message);
  },

  async unlockAccusation(gameId: string, generation: number): Promise<void> {
    const sb = getClient();
    const { error } = await sb.rpc("bj_unlock_accusation", {
      p_game: gameId,
      p_generation: generation,
    });
    if (error) throw new Error(error.message);
  },

  async revealFinal(gameId: string, generation: number): Promise<void> {
    const sb = getClient();
    const { error } = await sb.rpc("bj_reveal_final", {
      p_game: gameId,
      p_generation: generation,
    });
    if (error) throw new Error(error.message);
  },

  async resetGame(gameId: string, generation: number): Promise<number> {
    const sb = getClient();
    const { data, error } = await sb.rpc("bj_reset_game", {
      p_game: gameId,
      p_generation: generation,
    });
    if (error) throw new Error(error.message);
    return Number(data);
  },

  async takeLoginAttempt(
    scope: string,
    limit: number,
    seconds: number
  ): Promise<boolean> {
    const sb = getClient();
    const { data, error } = await sb.rpc("bj_take_login_attempt", {
      p_scope: scope,
      p_limit: limit,
      p_seconds: seconds,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },
};

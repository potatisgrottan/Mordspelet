import "server-only";
import { randomUUID } from "node:crypto";
import type { GameMode, RoleId, ClueId } from "../types";

export interface GameStateRecord {
  id: string;
  mode: GameMode;
  generation: number;
  revision: number;
  signal_topic: string;
  act: number;
  final_accusation: RoleId[] | null;
  final_revealed: boolean;
  published_round_id: string | null;
  updated_at: string;
}

export interface RoleClaimRecord {
  game_id: string;
  role_id: RoleId;
  token_hash: string;
  claimed_at: string;
}

export interface ClueStatusRecord {
  game_id: string;
  clue_id: ClueId;
  revealed: boolean;
  changed_at: string;
}

export interface VotingRoundRecord {
  id: string;
  game_id: string;
  round_no: number;
  parent_round_id: string | null;
  kind: "main" | "runoff";
  candidate_ids: RoleId[];
  eligible_ids: RoleId[];
  opened_at: string;
  closed_at: string | null;
}

export interface VoteRecord {
  game_id: string;
  round_id: string;
  voter_role_id: RoleId;
  choices: RoleId[];
  submitted_at: string;
}

export interface LoginLimitRecord {
  scope: string;
  window_start: number;
  attempts: number;
}

// In-memory tables
const gameStates: Map<GameMode, GameStateRecord> = new Map([
  [
    "live",
    {
      id: "00000000-0000-0000-0000-000000000001",
      mode: "live",
      generation: 1,
      revision: 0,
      signal_topic: randomUUID(),
      act: 1,
      final_accusation: null,
      final_revealed: false,
      published_round_id: null,
      updated_at: new Date().toISOString(),
    },
  ],
  [
    "test",
    {
      id: "00000000-0000-0000-0000-000000000002",
      mode: "test",
      generation: 1,
      revision: 0,
      signal_topic: randomUUID(),
      act: 1,
      final_accusation: null,
      final_revealed: false,
      published_round_id: null,
      updated_at: new Date().toISOString(),
    },
  ],
]);

const roleClaims: RoleClaimRecord[] = [];
const clueStatuses: ClueStatusRecord[] = [];
const votingRounds: VotingRoundRecord[] = [];
const votes: VoteRecord[] = [];
const loginLimits: Map<string, LoginLimitRecord> = new Map();

function validRoles(ids: string[], min = 1): boolean {
  if (!ids || ids.length < min || ids.length > 13) return false;
  const unique = new Set(ids);
  if (unique.size !== ids.length) return false;
  return ids.every((id) => /^role-(0[1-9]|1[0-3])$/.test(id));
}

function lockGame(gameId: string, generation: number): GameStateRecord {
  for (const g of gameStates.values()) {
    if (g.id === gameId) {
      if (g.generation !== generation) throw new Error("STALE_SESSION");
      return g;
    }
  }
  throw new Error("STALE_SESSION");
}

function touchGame(gameId: string): void {
  for (const g of gameStates.values()) {
    if (g.id === gameId) {
      g.revision += 1;
      g.updated_at = new Date().toISOString();
      return;
    }
  }
}

export const mockStore = {
  getGameState(mode: GameMode): GameStateRecord {
    return gameStates.get(mode)!;
  },

  getGameStateById(gameId: string): GameStateRecord | null {
    for (const g of gameStates.values()) {
      if (g.id === gameId) return g;
    }
    return null;
  },

  getRoleClaims(gameId: string): RoleClaimRecord[] {
    return roleClaims.filter((c) => c.game_id === gameId);
  },

  getClueStatuses(gameId: string): ClueStatusRecord[] {
    return clueStatuses.filter((c) => c.game_id === gameId);
  },

  getVotingRounds(gameId: string): VotingRoundRecord[] {
    return votingRounds.filter((r) => r.game_id === gameId);
  },

  hasVoted(roundId: string, voterRoleId: RoleId): boolean {
    return votes.some(
      (v) => v.round_id === roundId && v.voter_role_id === voterRoleId
    );
  },

  claim(gameId: string, generation: number, roleId: RoleId, tokenHash: string): string {
    const g = lockGame(gameId, generation);
    if (g.final_accusation !== null) throw new Error("GAME_LOCKED");
    if (!validRoles([roleId]) || !tokenHash || !/^[0-9a-f]{64}$/.test(tokenHash)) {
      throw new Error("INVALID_CLAIM");
    }

    const existingClaim = roleClaims.find(
      (c) => c.game_id === gameId && c.token_hash === tokenHash
    );
    if (existingClaim) {
      if (existingClaim.role_id === roleId) return roleId;
      throw new Error("ALREADY_CLAIMED");
    }

    const roleTaken = roleClaims.some(
      (c) => c.game_id === gameId && c.role_id === roleId
    );
    if (roleTaken) throw new Error("ROLE_TAKEN");

    roleClaims.push({
      game_id: gameId,
      role_id: roleId,
      token_hash: tokenHash,
      claimed_at: new Date().toISOString(),
    });

    touchGame(gameId);
    return roleId;
  },

  releaseRole(gameId: string, generation: number, roleId: RoleId): void {
    lockGame(gameId, generation);
    if (!validRoles([roleId])) throw new Error("INVALID_ROLE");

    const index = roleClaims.findIndex(
      (c) => c.game_id === gameId && c.role_id === roleId
    );
    if (index !== -1) {
      roleClaims.splice(index, 1);
    }
    touchGame(gameId);
  },

  setClue(gameId: string, generation: number, clueId: ClueId, revealed: boolean): void {
    lockGame(gameId, generation);
    const existing = clueStatuses.find(
      (c) => c.game_id === gameId && c.clue_id === clueId
    );
    if (existing) {
      existing.revealed = revealed;
      existing.changed_at = new Date().toISOString();
    } else {
      clueStatuses.push({
        game_id: gameId,
        clue_id: clueId,
        revealed,
        changed_at: new Date().toISOString(),
      });
    }
    touchGame(gameId);
  },

  setAct(gameId: string, generation: number, act: number): void {
    const g = lockGame(gameId, generation);
    if (act < 1 || act > 3) throw new Error("INVALID_ACT");
    g.act = act;
    touchGame(gameId);
  },

  tally(gameId: string, roundId: string) {
    const r = votingRounds.find((rd) => rd.game_id === gameId && rd.id === roundId);
    if (!r) throw new Error("ROUND_NOT_FOUND");

    const roundVotes = votes.filter(
      (v) => v.game_id === gameId && v.round_id === roundId
    );
    const counts = r.candidate_ids.map((candidateId) => {
      const count = roundVotes.filter((v) => v.choices.includes(candidateId)).length;
      return { candidateId, count };
    });

    // Sort counts descending
    counts.sort((a, b) => b.count - a.count || a.candidateId.localeCompare(b.candidateId));

    return {
      roundId: r.id,
      roundNo: r.round_no,
      closed: r.closed_at !== null,
      submitted: roundVotes.length,
      eligible: r.eligible_ids.length,
      counts,
    };
  },

  openRound(
    gameId: string,
    generation: number,
    candidates: RoleId[],
    eligible?: RoleId[],
    parentId?: string | null
  ): string {
    const g = lockGame(gameId, generation);
    if (g.final_accusation !== null) throw new Error("FINAL_LOCKED");
    if (!validRoles(candidates, 2)) throw new Error("INVALID_CANDIDATES");

    const allRoles: RoleId[] = Array.from(
      { length: 13 },
      (_, i) => `role-${String(i + 1).padStart(2, "0")}` as RoleId
    );

    const prevRounds = votingRounds
      .filter((r) => r.game_id === gameId)
      .sort((a, b) => b.round_no - a.round_no);
    const prev = prevRounds[0];

    let roundNo = 1;
    let finalEligible: RoleId[] = [];
    let parentRoundId: string | null = null;
    let kind: "main" | "runoff" = "main";

    if (!prev) {
      if (parentId) throw new Error("INVALID_PARENT");
      // Must contain all 13 roles
      const hasAll =
        allRoles.every((r) => candidates.includes(r)) &&
        candidates.every((c) => allRoles.includes(c));
      if (!hasAll) throw new Error("MAIN_REQUIRES_ALL_CANDIDATES");

      const claimed = roleClaims
        .filter((c) => c.game_id === gameId)
        .map((c) => c.role_id)
        .sort();

      if (eligible) {
        if (!validRoles(eligible) || !eligible.every((e) => claimed.includes(e))) {
          throw new Error("INVALID_ELIGIBILITY");
        }
        finalEligible = eligible;
      } else {
        finalEligible = claimed;
      }

      if (!validRoles(finalEligible)) throw new Error("NO_ELIGIBLE_ROLES");
    } else {
      if (prev.closed_at === null) throw new Error("ROUND_ALREADY_OPEN");
      const targetParentId = parentId || prev.id;
      const parent = votingRounds.find(
        (r) => r.game_id === gameId && r.id === targetParentId && r.closed_at !== null
      );
      if (!parent) throw new Error("INVALID_PARENT");

      if (!candidates.every((c) => parent.candidate_ids.includes(c))) {
        throw new Error("INVALID_RUNOFF_SCOPE");
      }

      const parentTally = this.tally(gameId, parent.id);
      const candidateCounts = candidates.map(
        (c) => parentTally.counts.find((tc) => tc.candidateId === c)?.count ?? 0
      );
      const uniqueScores = new Set(candidateCounts);
      const maxScore = candidateCounts[0] ?? 0;

      if (uniqueScores.size !== 1 || maxScore === 0) {
        throw new Error("NOT_POSITIVE_TIE");
      }

      // Check that ALL candidates with this tie score from the parent are included
      const allParentWithScore = parentTally.counts
        .filter((tc) => tc.count === maxScore)
        .map((tc) => tc.candidateId);

      const hasAllTied = allParentWithScore.every((id) => candidates.includes(id));
      if (!hasAllTied) {
        throw new Error("INCOMPLETE_TIE_GROUP");
      }

      finalEligible = parent.eligible_ids;
      if (
        eligible &&
        !(
          eligible.length === finalEligible.length &&
          eligible.every((e) => finalEligible.includes(e))
        )
      ) {
        throw new Error("RUNOFF_ELIGIBILITY_FIXED");
      }

      roundNo = prev.round_no + 1;
      parentRoundId = parent.id;
      kind = "runoff";
    }

    const newRoundId = randomUUID();
    votingRounds.push({
      id: newRoundId,
      game_id: gameId,
      round_no: roundNo,
      parent_round_id: parentRoundId,
      kind,
      candidate_ids: candidates,
      eligible_ids: finalEligible,
      opened_at: new Date().toISOString(),
      closed_at: null,
    });

    g.published_round_id = null;
    touchGame(gameId);
    return newRoundId;
  },

  castVote(
    gameId: string,
    generation: number,
    roundId: string,
    tokenHash: string,
    choices: RoleId[]
  ): "accepted" | "already_accepted" {
    const g = lockGame(gameId, generation);
    const claim = roleClaims.find(
      (c) => c.game_id === gameId && c.token_hash === tokenHash
    );
    if (!claim) throw new Error("NO_ROLE_SESSION");

    const voter = claim.role_id;
    const round = votingRounds.find((r) => r.game_id === gameId && r.id === roundId);
    if (!round || !round.eligible_ids.includes(voter)) {
      throw new Error("NOT_ELIGIBLE");
    }

    if (
      !validRoles(choices) ||
      !choices.every((c) => round.candidate_ids.includes(c)) ||
      choices.includes(voter)
    ) {
      throw new Error("INVALID_BALLOT");
    }

    const existingVote = votes.find(
      (v) => v.round_id === roundId && v.voter_role_id === voter
    );
    if (existingVote) {
      const match =
        existingVote.choices.length === choices.length &&
        existingVote.choices.every((c) => choices.includes(c));
      if (match) return "already_accepted";
      throw new Error("BALLOT_LOCKED");
    }

    if (round.closed_at !== null || g.final_accusation !== null) {
      throw new Error("ROUND_CLOSED");
    }

    votes.push({
      game_id: gameId,
      round_id: roundId,
      voter_role_id: voter,
      choices,
      submitted_at: new Date().toISOString(),
    });

    touchGame(gameId);
    return "accepted";
  },

  closeRound(
    gameId: string,
    generation: number,
    roundId: string,
    allowIncomplete = false
  ): void {
    lockGame(gameId, generation);
    const round = votingRounds.find((r) => r.game_id === gameId && r.id === roundId);
    if (!round) throw new Error("ROUND_NOT_FOUND");
    if (round.closed_at !== null) return;

    const roundVotes = votes.filter((v) => v.round_id === roundId);
    if (roundVotes.length < round.eligible_ids.length && !allowIncomplete) {
      throw new Error("PENDING_VOTES");
    }

    round.closed_at = new Date().toISOString();
    touchGame(gameId);
  },

  publishRound(gameId: string, generation: number, roundId: string | null): void {
    const g = lockGame(gameId, generation);
    if (roundId !== null) {
      const round = votingRounds.find(
        (r) => r.game_id === gameId && r.id === roundId && r.closed_at !== null
      );
      const hasOpen = votingRounds.some(
        (r) => r.game_id === gameId && r.closed_at === null
      );
      if (!round || hasOpen) throw new Error("ROUND_NOT_PUBLISHABLE");
    }
    g.published_round_id = roundId;
    touchGame(gameId);
  },

  lockAccusation(gameId: string, generation: number, choices: RoleId[]): void {
    const g = lockGame(gameId, generation);
    if (!validRoles(choices)) throw new Error("INVALID_ACCUSATION");
    const hasOpen = votingRounds.some(
      (r) => r.game_id === gameId && r.closed_at === null
    );
    const hasClosed = votingRounds.some(
      (r) => r.game_id === gameId && r.closed_at !== null
    );
    if (g.final_accusation !== null || hasOpen || !hasClosed) {
      throw new Error("FINAL_NOT_READY");
    }

    g.final_accusation = choices;
    touchGame(gameId);
  },

  unlockAccusation(gameId: string, generation: number): void {
    const g = lockGame(gameId, generation);
    if (g.final_revealed) throw new Error("FINAL_ALREADY_REVEALED");
    g.final_accusation = null;
    touchGame(gameId);
  },

  revealFinal(gameId: string, generation: number): void {
    const g = lockGame(gameId, generation);
    if (g.final_accusation === null) throw new Error("FINAL_NOT_LOCKED");
    g.final_revealed = true;
    touchGame(gameId);
  },

  resetGame(gameId: string, generation: number): number {
    const g = lockGame(gameId, generation);

    // Cascade delete rounds and votes
    const gameRounds = votingRounds.filter((r) => r.game_id === gameId);
    for (const r of gameRounds) {
      const vIndices = votes
        .map((v, i) => (v.round_id === r.id ? i : -1))
        .filter((i) => i !== -1)
        .reverse();
      for (const idx of vIndices) votes.splice(idx, 1);
    }
    const rIndices = votingRounds
      .map((r, i) => (r.game_id === gameId ? i : -1))
      .filter((i) => i !== -1)
      .reverse();
    for (const idx of rIndices) votingRounds.splice(idx, 1);

    // Delete claims
    const cIndices = roleClaims
      .map((c, i) => (c.game_id === gameId ? i : -1))
      .filter((i) => i !== -1)
      .reverse();
    for (const idx of cIndices) roleClaims.splice(idx, 1);

    // Delete clues
    const clIndices = clueStatuses
      .map((c, i) => (c.game_id === gameId ? i : -1))
      .filter((i) => i !== -1)
      .reverse();
    for (const idx of clIndices) clueStatuses.splice(idx, 1);

    g.generation += 1;
    g.revision += 1;
    g.signal_topic = randomUUID();
    g.act = 1;
    g.final_accusation = null;
    g.final_revealed = false;
    g.published_round_id = null;
    g.updated_at = new Date().toISOString();

    return g.generation;
  },

  takeLoginAttempt(scope: string, limit: number, seconds: number): boolean {
    if (!scope || scope.length > 128 || limit < 1 || limit > 1000 || seconds < 1 || seconds > 86400) {
      throw new Error("INVALID_LIMIT");
    }

    const now = Date.now();
    const existing = loginLimits.get(scope);

    if (!existing || now - existing.window_start >= seconds * 1000) {
      loginLimits.set(scope, { scope, window_start: now, attempts: 1 });
      return 1 <= limit;
    }

    existing.attempts = Math.min(existing.attempts + 1, 1000000);
    return existing.attempts <= limit;
  },
};

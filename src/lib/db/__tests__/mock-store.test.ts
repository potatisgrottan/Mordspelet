import test from "node:test";
import assert from "node:assert/strict";
import { mockStore } from "../mock-store.server.ts";
import type { RoleId } from "../../types.ts";

test("MockStore replicates 002_smoke_test.sql perfectly", () => {
  const g = mockStore.getGameState("test");
  const gameId = g.id;
  let ver = g.generation;

  // 1. Reset game
  ver = mockStore.resetGame(gameId, ver);

  const h1 = "a".repeat(64);
  const h2 = "b".repeat(64);
  const h3 = "c".repeat(64);

  // 2. Claims
  assert.equal(mockStore.claim(gameId, ver, "role-01", h1), "role-01");
  assert.equal(mockStore.claim(gameId, ver, "role-02", h2), "role-02");

  // 3. Claim role-01 with h3 -> ROLE_TAKEN
  assert.throws(() => mockStore.claim(gameId, ver, "role-01", h3), /ROLE_TAKEN/);

  // 4. Claim role-03 with h1 -> ALREADY_CLAIMED
  assert.throws(() => mockStore.claim(gameId, ver, "role-03", h1), /ALREADY_CLAIMED/);

  // 5. Clues
  mockStore.setClue(gameId, ver, "L10", true);
  mockStore.setClue(gameId, ver, "L10", false);
  const clue10 = mockStore.getClueStatuses(gameId).find((c) => c.clue_id === "L10");
  assert.equal(clue10?.revealed, false);

  // 6. Open round
  const allRoles: RoleId[] = Array.from(
    { length: 13 },
    (_, i) => `role-${String(i + 1).padStart(2, "0")}` as RoleId
  );
  const round1 = mockStore.openRound(gameId, ver, allRoles);

  // 7. Vote own role -> INVALID_BALLOT
  assert.throws(
    () => mockStore.castVote(gameId, ver, round1, h1, ["role-01"]),
    /INVALID_BALLOT/
  );

  // 8. Duplicate choice -> INVALID_BALLOT
  assert.throws(
    () => mockStore.castVote(gameId, ver, round1, h1, ["role-03", "role-03"]),
    /INVALID_BALLOT/
  );

  // 9. Valid vote -> accepted
  assert.equal(
    mockStore.castVote(gameId, ver, round1, h1, ["role-03", "role-04"]),
    "accepted"
  );

  // 10. Idempotent retry -> already_accepted
  assert.equal(
    mockStore.castVote(gameId, ver, round1, h1, ["role-04", "role-03"]),
    "already_accepted"
  );

  // 11. Altered vote -> BALLOT_LOCKED
  assert.throws(
    () => mockStore.castVote(gameId, ver, round1, h1, ["role-06"]),
    /BALLOT_LOCKED/
  );

  // 12. Close with pending votes -> PENDING_VOTES
  assert.throws(() => mockStore.closeRound(gameId, ver, round1, false), /PENDING_VOTES/);

  // 13. Release role-01, claim by h3
  mockStore.releaseRole(gameId, ver, "role-01");
  mockStore.claim(gameId, ver, "role-01", h3);

  // 14. New session on same role tries to vote -> BALLOT_LOCKED
  assert.throws(
    () => mockStore.castVote(gameId, ver, round1, h3, ["role-06"]),
    /BALLOT_LOCKED/
  );

  // 15. Role-02 votes
  assert.equal(
    mockStore.castVote(gameId, ver, round1, h2, ["role-03", "role-04"]),
    "accepted"
  );

  // 16. Tally check
  const tally1 = mockStore.tally(gameId, round1);
  assert.equal(tally1.submitted, 2);
  const count3 = tally1.counts.find((c) => c.candidateId === "role-03")?.count;
  const count4 = tally1.counts.find((c) => c.candidateId === "role-04")?.count;
  assert.equal(count3, 2);
  assert.equal(count4, 2);

  // 17 & 18. Close and publish
  mockStore.closeRound(gameId, ver, round1);
  mockStore.publishRound(gameId, ver, round1);

  // 19. Open runoff between role-03 and role-04
  const round2 = mockStore.openRound(gameId, ver, ["role-03", "role-04"]);

  // 20. Votes in runoff
  assert.equal(mockStore.castVote(gameId, ver, round2, h3, ["role-03"]), "accepted");
  assert.equal(mockStore.castVote(gameId, ver, round2, h2, ["role-04"]), "accepted");

  // 21. Close runoff
  mockStore.closeRound(gameId, ver, round2);

  // 22. Reveal final before locking accusation -> FINAL_NOT_LOCKED
  assert.throws(() => mockStore.revealFinal(gameId, ver), /FINAL_NOT_LOCKED/);

  // 23 & 24. Lock accusation and reveal final
  mockStore.lockAccusation(gameId, ver, ["role-03", "role-04"]);
  mockStore.revealFinal(gameId, ver);

  // 25. Reset
  const oldVer = ver;
  ver = mockStore.resetGame(gameId, ver);
  assert.equal(ver, oldVer + 1);

  // 26. Stale session test
  assert.throws(
    () => mockStore.claim(gameId, oldVer, "role-01", h1),
    /STALE_SESSION/
  );
});

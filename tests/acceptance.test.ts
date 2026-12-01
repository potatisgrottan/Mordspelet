import test from "node:test";
import assert from "node:assert/strict";
import { mockStore } from "../src/lib/db/mock-store.server.ts";
import {
  scoreAccusation,
  getRolesCatalogue,
  getCandidates,
  getCluesIndex,
  getPrivateRoleCard,
  getFacit,
  resolveAssetPath,
  isValidRoleId,
  isValidClueId,
} from "../src/lib/server-data/game-data.ts";
import {
  signPayload,
  verifySignedPayload,
  hashToken,
  generateSecureToken,
  verifyJoinCode,
  verifyGmPin,
} from "../src/lib/session.server.ts";
import type { RoleId, SessionPayload, GmSessionPayload } from "../src/lib/types.ts";

test("S02 & S03 & S04: Game Data & Manifest Integrity", () => {
  const roles = getRolesCatalogue(true);
  assert.equal(roles.length, 13);
  const totalMembers = roles.flatMap((r) => r.members);
  assert.equal(totalMembers.length, 19);

  const candidates = getCandidates();
  assert.equal(candidates.length, 13);
  assert.equal(roles.filter((r) => r.family).length, 4);

  // Check that candidate adult candidates match
  for (const r of roles) {
    const cand = candidates.find((c) => c.id === r.id);
    assert.ok(cand, `Missing candidate for ${r.id}`);
    const card = getPrivateRoleCard(r.id);
    assert.ok(card, `Missing private card for ${r.id}`);
    assert.equal(card.sections.length, 6);
  }

  // Clues count
  const clues = getCluesIndex();
  assert.equal(clues.length, 15);
  assert.equal(clues.filter((c) => c.type === "ordinary").length, 10);
  assert.equal(clues.filter((c) => c.type === "reserve").length, 5);

  // Original PNG assets
  for (const c of clues) {
    const p = resolveAssetPath("clue", c.id);
    assert.ok(p, `Missing asset path for clue ${c.id}`);
  }

  // Santa portraits
  const algot = resolveAssetPath("gm", "algot-rask");
  const tomten = resolveAssetPath("gm", "riktiga-tomten");
  assert.ok(algot);
  assert.ok(tomten);
});

test("F03: Scoring logic matches facit rules exactly", () => {
  const facit = getFacit();
  const correct = facit.correctCandidateIds;
  assert.deepEqual(correct.sort(), ["role-05", "role-08"]);

  // Exact set = vinst
  assert.equal(scoreAccusation(["role-05", "role-08"]), "vinst");
  assert.equal(scoreAccusation(["role-08", "role-05"]), "vinst");

  // Non-empty intersection not exact = oavgjort
  assert.equal(scoreAccusation(["role-05"]), "oavgjort");
  assert.equal(scoreAccusation(["role-08"]), "oavgjort");
  assert.equal(scoreAccusation(["role-05", "role-01"]), "oavgjort");
  assert.equal(scoreAccusation(["role-05", "role-08", "role-01"]), "oavgjort");

  // Empty intersection = förlust
  assert.equal(scoreAccusation(["role-01"]), "förlust");
  assert.equal(scoreAccusation(["role-02", "role-03"]), "förlust");
});

test("A01 & A06: Session signature, Gate code, GM PIN validation", () => {
  // Join code verification - open access per user request
  assert.equal(verifyJoinCode("any-code"), true);

  // GM PIN verification - static fixed code 1143 always accepted
  assert.equal(verifyGmPin("1143"), true);
  assert.equal(verifyGmPin("0000"), false);

  // HMAC signature tampering protection
  const token = generateSecureToken();
  const payload: SessionPayload = {
    token,
    type: "guest",
    mode: "live",
    gameId: "00000000-0000-0000-0000-000000000001",
    generation: 1,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  const signed = signPayload(payload);
  const verified = verifySignedPayload<SessionPayload>(signed);
  assert.ok(verified);
  assert.equal(verified.token, token);

  // Tampered payload
  const [dataB64, sig] = signed.split(".");
  const tamperedData = Buffer.from(
    JSON.stringify({ ...payload, type: "gm" }),
    "utf-8"
  ).toString("base64url");
  const tamperedToken = `${tamperedData}.${sig}`;
  assert.equal(verifySignedPayload(tamperedToken), null);
});

test("A02-A05 & V01-V13 & R01-R02: Full 13-role playthrough & security invariants", () => {
  const g = mockStore.getGameState("test");
  const gameId = g.id;
  let ver = mockStore.resetGame(gameId, g.generation);

  // Generate 13 distinct session tokens for 13 players
  const tokens = Array.from({ length: 13 }, () => generateSecureToken());
  const tokenHashes = tokens.map((t) => hashToken(t));
  const allRoles: RoleId[] = Array.from(
    { length: 13 },
    (_, i) => `role-${String(i + 1).padStart(2, "0")}` as RoleId
  );

  // A02: Claims
  for (let i = 0; i < 13; i++) {
    const claimed = mockStore.claim(gameId, ver, allRoles[i], tokenHashes[i]);
    assert.equal(claimed, allRoles[i]);
  }

  // A02: Another client tries to claim already taken role
  const rivalTokenHash = hashToken(generateSecureToken());
  assert.throws(
    () => mockStore.claim(gameId, ver, "role-01", rivalTokenHash),
    /ROLE_TAKEN/
  );

  // A03: Same session tries to claim a different role
  assert.throws(
    () => mockStore.claim(gameId, ver, "role-02", tokenHashes[0]),
    /ALREADY_CLAIMED/
  );

  // Idempotent retry with same role succeeds
  assert.equal(
    mockStore.claim(gameId, ver, "role-01", tokenHashes[0]),
    "role-01"
  );

  // C01-C03: Clues manipulation
  mockStore.setClue(gameId, ver, "L10", true);
  mockStore.setClue(gameId, ver, "L01", true);
  const activeClues = mockStore.getClueStatuses(gameId).filter((c) => c.revealed);
  assert.equal(activeClues.length, 2);

  // Hide L10
  mockStore.setClue(gameId, ver, "L10", false);
  const activeCluesAfter = mockStore.getClueStatuses(gameId).filter((c) => c.revealed);
  assert.equal(activeCluesAfter.length, 1);
  assert.equal(activeCluesAfter[0].clue_id, "L01");

  // V01: Cannot vote before round is opened
  assert.throws(
    () => mockStore.castVote(gameId, ver, "non-existent-round", tokenHashes[0], ["role-02"]),
    /NOT_ELIGIBLE/
  );

  // V02: Open main round with all 13 candidates
  const round1 = mockStore.openRound(gameId, ver, allRoles);
  assert.ok(round1);

  // V04: Player cannot vote for their own role
  assert.throws(
    () => mockStore.castVote(gameId, ver, round1, tokenHashes[0], ["role-01"]),
    /INVALID_BALLOT/
  );

  // V03: 13 distinct ballots submitted
  // Cast ballots:
  // Role 1 votes for role-05, role-08
  // Role 2 votes for role-05, role-08
  // Role 3 votes for role-05, role-08
  // Role 4 votes for role-05, role-06
  // Role 5 votes for role-08 (cannot vote for role-05)
  // Role 6 to 13 vote for role-05
  assert.equal(
    mockStore.castVote(gameId, ver, round1, tokenHashes[0], ["role-05", "role-08"]),
    "accepted"
  );
  // V03 Idempotent retry
  assert.equal(
    mockStore.castVote(gameId, ver, round1, tokenHashes[0], ["role-08", "role-05"]),
    "already_accepted"
  );
  // V05 Changed ballot rejected
  assert.throws(
    () => mockStore.castVote(gameId, ver, round1, tokenHashes[0], ["role-06"]),
    /BALLOT_LOCKED/
  );

  for (let i = 1; i < 13; i++) {
    const voterRole = allRoles[i];
    const choices = voterRole === "role-05" ? ["role-08"] : ["role-05"];
    assert.equal(
      mockStore.castVote(gameId, ver, round1, tokenHashes[i], choices as RoleId[]),
      "accepted"
    );
  }

  // V08: Tally check
  const tally = mockStore.tally(gameId, round1);
  assert.equal(tally.submitted, 13);
  assert.equal(tally.eligible, 13);
  const count05 = tally.counts.find((c) => c.candidateId === "role-05")?.count;
  assert.equal(count05, 12); // Voted by 12 other roles (role-05 couldn't vote for self)

  // V09: Close round
  mockStore.closeRound(gameId, ver, round1);

  // V13: Publish round
  mockStore.publishRound(gameId, ver, round1);

  // F01: Cannot reveal final before accusation is locked
  assert.throws(() => mockStore.revealFinal(gameId, ver), /FINAL_NOT_LOCKED/);

  // Lock accusation: group accuses role-05 and role-08
  mockStore.lockAccusation(gameId, ver, ["role-05", "role-08"]);

  // Reveal final
  mockStore.revealFinal(gameId, ver);

  // Verify scoring
  const outcome = scoreAccusation(["role-05", "role-08"]);
  assert.equal(outcome, "vinst");

  // R01: Total reset bumps generation and clears votes
  const nextVer = mockStore.resetGame(gameId, ver);
  assert.equal(nextVer, ver + 1);
  assert.equal(mockStore.getRoleClaims(gameId).length, 0);
  assert.equal(mockStore.getVotingRounds(gameId).length, 0);

  // Stale session rejected
  assert.throws(
    () => mockStore.claim(gameId, ver, "role-01", tokenHashes[0]),
    /STALE_SESSION/
  );
});

test("A07: Public character portraits, clues, and manor map resolve reliably", () => {
  // All 19 participants have working portraits
  const roles = getRolesCatalogue(true);
  for (const r of roles) {
    for (const m of r.members) {
      const portrait = resolveAssetPath("portrait", m.id);
      assert.ok(portrait, `Portrait for member ${m.id} should resolve`);
      assert.equal(portrait.contentType, "image/webp");
    }
  }

  // Ture Julfrid GM portrait resolves
  const gmPortrait = resolveAssetPath("portrait", "ture-julfrid");
  assert.ok(gmPortrait, "Ture Julfrid portrait should resolve");

  // Public manor map resolves
  const map = resolveAssetPath("image", "karta");
  assert.ok(map, "Manor map should resolve");
  assert.equal(map.contentType, "image/png");

  // Clues resolve
  const clue01 = resolveAssetPath("clue", "L01");
  assert.ok(clue01, "Clue L01 should resolve");
  assert.equal(clue01.contentType, "image/png");

  // Role ID portrait alias resolves
  const role01Portrait = resolveAssetPath("portrait", "role-01");
  assert.ok(role01Portrait, "role-01 portrait should resolve");

  // Every role member has non-empty realName populated
  for (const r of roles) {
    for (const m of r.members) {
      assert.ok(m.realName && m.realName.length > 0, `Member ${m.name} should have realName`);
    }
  }
});

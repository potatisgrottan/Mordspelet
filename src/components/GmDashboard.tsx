"use client";

import { useEffect, useState } from "react";

interface Props {
  mode?: "live" | "test";
}

export default function GmDashboard({ mode = "live" }: Props) {
  const [data, setData] = useState<any>(null);
  const [manus, setManus] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"control" | "manus">("control");
  const [manusPage, setManusPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  // Accusation selection
  const [selectedAccused, setSelectedAccused] = useState<string[]>([]);
  // Reset dialog
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmation, setResetConfirmation] = useState("");

  async function refresh() {
    try {
      const res = await fetch(`/api/game/${mode}/gm/dashboard`, { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = `/?mode=${mode}`;
        return;
      }
      if (res.ok) {
        const d = await res.json();
        setData(d);
        if (d.gameState?.finalAccusation) {
          setSelectedAccused(d.gameState.finalAccusation);
        }
      }
    } catch {}
  }

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 4000);
    return () => clearInterval(interval);
  }, [mode]);

  useEffect(() => {
    fetch(`/api/game/${mode}/gm/manus`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((m) => {
        if (m) setManus(m);
      })
      .catch(() => {});
  }, [mode]);

  async function handleSetAct(act: number) {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/game/${mode}/gm/act`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ act }),
      });
      if (res.ok) refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleClue(clueId: string, currentRevealed: boolean) {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/game/${mode}/gm/clue`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clueId, revealed: !currentRevealed }),
      });
      if (res.ok) refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleReleaseRole(roleId: string, roleName: string) {
    if (!window.confirm(`Vill du verkligen frigöra rollen "${roleName}" så att en gäst kan välja den på nytt?`)) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/game/${mode}/gm/role/release`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId }),
      });
      if (res.ok) refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenMainRound() {
    if (!data) return;
    const allCandidateIds = data.roles.map((r: any) => r.id);
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/game/${mode}/gm/round/open`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds: allCandidateIds }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Kunde inte öppna omröstningen.");
      refresh();
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Fel.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseRound(allowIncomplete = false) {
    if (!data?.openRoundTally) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/game/${mode}/gm/round/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundId: data.openRoundTally.roundId,
          allowIncomplete,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        if (d.error?.includes("Alla röstberättigade")) {
          if (window.confirm("Alla har inte röstat än. Vill du avsluta omgången ändå?")) {
            await handleCloseRound(true);
            return;
          }
        }
        throw new Error(d.error || "Kunde inte stänga omröstningen.");
      }
      refresh();
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Fel.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePublish(roundId: string | null) {
    setBusy(true);
    setMsg("");
    try {
      const target = data?.gameState?.publishedRoundId === roundId ? null : roundId;
      const res = await fetch(`/api/game/${mode}/gm/round/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roundId: target }),
      });
      if (res.ok) refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenRunoff(tiedCandidates: string[]) {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/game/${mode}/gm/round/open`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds: tiedCandidates }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Kunde inte starta skiljeomgång.");
      refresh();
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Fel vid skiljeomröstning.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLockAccusation() {
    if (selectedAccused.length === 0) {
      alert("Välj minst en misstänkt person för gruppens slutanklagelse.");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/game/${mode}/gm/accusation/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ choices: selectedAccused }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Kunde inte låsa slutanklagelsen.");
      refresh();
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Fel.");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockAccusation() {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/game/${mode}/gm/accusation/unlock`, {
        method: "POST",
      });
      if (res.ok) refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleRevealFinal() {
    if (!window.confirm("Är du säker? Detta avslöjar facit och finalen för samtliga deltagare!")) {
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/game/${mode}/gm/final/reveal`, {
        method: "POST",
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Kunde inte avslöja finalen.");
      refresh();
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Fel.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetGame() {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/game/${mode}/gm/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: resetConfirmation.trim() }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Återställningen misslyckades.");
      window.location.href = `/?mode=${mode}`;
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Fel vid återställning.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <div style={{ textAlign: "center", padding: "60px", color: "var(--gold-light)" }}>
        Laddar spelledarkontrollpanel ({mode.toUpperCase()})…
      </div>
    );
  }

  const { gameState, roles, clues, rounds, openRoundTally } = data;
  const currentAct = gameState.act;

  // Clues grouped
  const act1Clues = clues.filter((c: any) => c.recommendedAct === 1 && c.type === "ordinary");
  const act2Clues = clues.filter((c: any) => c.recommendedAct === 2 && c.type === "ordinary");
  const act3Clues = clues.filter((c: any) => c.recommendedAct === 3 && c.type === "ordinary");
  const reserveClues = clues.filter((c: any) => c.type === "reserve");

  // Tie detection on closed round
  const latestClosedRound = rounds.filter((r: any) => r.closed_at !== null).slice(-1)[0];

  return (
    <div style={{ maxWidth: "1140px", margin: "0 auto", padding: "16px 16px 80px" }}>
      {/* Top Header */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "2px solid var(--gold)",
          paddingBottom: "16px",
          marginBottom: "20px",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <p className="eyebrow" style={{ margin: 0 }}>
            BJÄLLERHOLM · KONTROLLPANEL
          </p>
          <h1 style={{ margin: 0, fontSize: "1.7rem", color: "var(--gold-light)" }}>
            Ture Julfrid ({mode.toUpperCase()}-LÄGE)
          </h1>
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <button
            type="button"
            className={activeTab === "control" ? "button-primary" : "button-quiet"}
            onClick={() => setActiveTab("control")}
            style={{ padding: "8px 16px" }}
          >
            Spelkontroll
          </button>
          <button
            type="button"
            className={activeTab === "manus" ? "button-primary" : "button-quiet"}
            onClick={() => setActiveTab("manus")}
            style={{ padding: "8px 16px" }}
          >
            Manus & Facit
          </button>
          <button
            type="button"
            className="button-quiet"
            onClick={() => (window.location.href = `/?mode=${mode}`)}
            style={{ padding: "8px 16px" }}
          >
            Till gästvy
          </button>
        </div>
      </header>

      {msg && (
        <div
          role="alert"
          style={{
            background: "#532c30",
            color: "#ffd0b8",
            padding: "10px 14px",
            borderRadius: "4px",
            border: "1px solid #bd6869",
            marginBottom: "16px",
          }}
        >
          {msg}
        </div>
      )}

      {activeTab === "control" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
          {/* Act Switcher */}
          <section
            style={{
              background: "rgba(20, 28, 22, 0.8)",
              border: "1px solid var(--line)",
              borderRadius: "6px",
              padding: "16px",
            }}
          >
            <h3 style={{ margin: "0 0 10px", color: "var(--gold-light)", fontSize: "1.05rem" }}>
              Aktstyrning (nuvarande: Akt {currentAct})
            </h3>
            <p style={{ margin: "0 0 12px", fontSize: "0.85rem", color: "var(--dim)" }}>
              Aktskifte är en etikett som hjälper gästerna att orientera sig. Det avslöjar inga kort automatiskt.
            </p>
            <div style={{ display: "flex", gap: "10px" }}>
              {[1, 2, 3].map((actNum) => (
                <button
                  key={actNum}
                  type="button"
                  className={currentAct === actNum ? "button-primary" : "button-quiet"}
                  style={{ flex: 1, padding: "10px" }}
                  onClick={() => handleSetAct(actNum)}
                  disabled={busy}
                >
                  Akt {actNum} {currentAct === actNum ? "✓" : ""}
                </button>
              ))}
            </div>
          </section>

          {/* Voting Control */}
          <section
            style={{
              background: "rgba(35, 20, 25, 0.85)",
              border: "2px solid #8b3a4a",
              borderRadius: "6px",
              padding: "18px",
            }}
          >
            <h3 style={{ margin: "0 0 8px", color: "#f7ced7", fontSize: "1.15rem" }}>
              Omröstning & Slutanklagelse
            </h3>

            {openRoundTally ? (
              <div style={{ marginTop: "12px" }}>
                <div
                  style={{
                    background: "rgba(104, 31, 44, 0.4)",
                    border: "1px solid var(--wine)",
                    borderRadius: "6px",
                    padding: "14px",
                    marginBottom: "16px",
                  }}
                >
                  <p className="eyebrow" style={{ color: "#f7ced7" }}>
                    ÖPPEN OMGÅNG {openRoundTally.roundNo}
                  </p>
                  <h4 style={{ margin: "4px 0", fontSize: "1.2rem", color: "var(--gold-light)" }}>
                    Inlämnade röstsedlar: {openRoundTally.submitted} av {openRoundTally.eligible}
                  </h4>
                  <p style={{ margin: 0, fontSize: "0.85rem", color: "#e8d2c4" }}>
                    Rösterna räknas individuellt live. GM ser endast anonyma poäng, aldrig vem som röstat på vem.
                  </p>
                </div>

                {/* Live Tally ranking */}
                <h4 style={{ color: "var(--gold-light)", margin: "14px 0 8px" }}>
                  Anonym poängställning i realtid:
                </h4>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
                    gap: "8px",
                    marginBottom: "18px",
                  }}
                >
                  {openRoundTally.counts.map((c: any) => (
                    <div
                      key={c.candidateId}
                      style={{
                        background: "#181d19",
                        border: "1px solid var(--line)",
                        borderRadius: "4px",
                        padding: "8px 12px",
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>
                        {c.name || c.candidateId} {c.realName ? `(${c.realName})` : ""}
                      </span>
                      <strong style={{ color: "var(--gold-light)" }}>{c.count} p</strong>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  className="button-primary"
                  style={{ padding: "12px 20px" }}
                  onClick={() => handleCloseRound(false)}
                  disabled={busy}
                >
                  Stäng omgång {openRoundTally.roundNo}
                </button>
              </div>
            ) : (
              <div>
                <p style={{ fontSize: "0.88rem", color: "var(--dim)", margin: "0 0 12px" }}>
                  Ingen omröstning pågår just nu. Öppna en runda när ni nått Akt III.
                </p>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="button-primary"
                    onClick={handleOpenMainRound}
                    disabled={busy || gameState.finalAccusation !== null}
                  >
                    Öppna huvudomröstning (alla 13 kandidater)
                  </button>
                </div>
              </div>
            )}

            {/* Published Results control */}
            {latestClosedRound && !openRoundTally && (
              <div style={{ marginTop: "20px", borderTop: "1px solid var(--line)", paddingTop: "14px" }}>
                <h4 style={{ color: "var(--gold-light)", margin: "0 0 8px" }}>
                  Resultathantering för omgång {latestClosedRound.round_no}
                </h4>

                {data.latestClosedTally && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
                      gap: "8px",
                      margin: "10px 0 16px",
                    }}
                  >
                    {data.latestClosedTally.counts.map((c: any) => (
                      <div
                        key={c.candidateId}
                        style={{
                          background: "#181d19",
                          border: "1px solid var(--line)",
                          borderRadius: "4px",
                          padding: "8px 12px",
                          display: "flex",
                          justifyContent: "space-between",
                        }}
                      >
                        <span>
                          {c.name || c.candidateId} {c.realName ? `(${c.realName})` : ""}
                        </span>
                        <strong style={{ color: "var(--gold-light)" }}>{c.count} p</strong>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  className={gameState.publishedRoundId === latestClosedRound.id ? "button-primary" : "button-quiet"}
                  onClick={() => handleTogglePublish(latestClosedRound.id)}
                  disabled={busy}
                >
                  {gameState.publishedRoundId === latestClosedRound.id
                    ? "✓ Resultat publicerat för gästerna (Klicka för att dölja)"
                    : "Publicera sammanräkning för gästerna"}
                </button>
              </div>
            )}

            {/* Final Accusation section */}
            <div style={{ marginTop: "24px", borderTop: "1px solid var(--line)", paddingTop: "16px" }}>
              <h4 style={{ color: "var(--gold-light)", margin: "0 0 6px" }}>
                Gruppens gemensamma slutanklagelse
              </h4>
              <p style={{ margin: "0 0 10px", fontSize: "0.85rem", color: "var(--dim)" }}>
                Diskutera med gästerna och markera den eller de personer som gruppen gemensamt anklagar. Lås valet innan tomten gör entré.
              </p>

              {gameState.finalAccusation ? (
                <div
                  style={{
                    background: "rgba(20, 35, 25, 0.8)",
                    border: "1px solid var(--gold)",
                    padding: "14px",
                    borderRadius: "4px",
                    marginBottom: "12px",
                  }}
                >
                  <p style={{ margin: "0 0 6px", color: "var(--gold-light)", fontWeight: "bold" }}>
                    Låst anklagelse:{" "}
                    {gameState.finalAccusation
                      .map((id: string) => {
                        const r = roles.find((role: any) => role.id === id);
                        if (!r) return id;
                        const realNames = r.members
                          ?.map((m: any) => m.realName)
                          .filter(Boolean)
                          .join(", ");
                        return realNames ? `${r.name} (${realNames})` : r.name;
                      })
                      .join(" & ")}
                  </p>
                  {!gameState.finalRevealed && (
                    <button
                      type="button"
                      className="button-quiet"
                      onClick={handleUnlockAccusation}
                      disabled={busy}
                      style={{ fontSize: "0.8rem", padding: "6px 12px" }}
                    >
                      Lås upp för rättelse
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ marginBottom: "14px" }}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                      gap: "8px",
                      margin: "10px 0",
                    }}
                  >
                    {roles.map((r: any) => {
                      const isChecked = selectedAccused.includes(r.id);
                      return (
                        <label
                          key={r.id}
                          style={{
                            display: "flex",
                            gap: "8px",
                            alignItems: "center",
                            background: isChecked ? "rgba(104, 31, 44, 0.4)" : "#161b18",
                            border: `1px solid ${isChecked ? "var(--gold)" : "var(--line)"}`,
                            padding: "6px 10px",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "0.85rem",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              setSelectedAccused((prev) =>
                                e.target.checked
                                  ? [...prev, r.id]
                                  : prev.filter((id) => id !== r.id)
                              );
                            }}
                          />
                          <span>{r.name}</span>
                        </label>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="button-primary"
                    onClick={handleLockAccusation}
                    disabled={busy || selectedAccused.length === 0}
                  >
                    Lås gruppens slutanklagelse
                  </button>
                </div>
              )}

              {/* Reveal final button */}
              {gameState.finalAccusation && !gameState.finalRevealed && (
                <div style={{ marginTop: "16px" }}>
                  <p style={{ margin: "0 0 8px", fontSize: "0.85rem", color: "#edd8a6" }}>
                    När du bytt om till tomten och gjort din fysiska entré: tryck här för att avslöja facit för gästerna.
                  </p>
                  <button
                    type="button"
                    className="button-primary"
                    style={{ background: "linear-gradient(135deg, #8b2333, #57121d)", borderColor: "#e66074", padding: "14px 24px", fontSize: "1.05rem" }}
                    onClick={handleRevealFinal}
                    disabled={busy}
                  >
                    🎅 Avslöja finalen och facit för alla gäster
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Clues Controller */}
          <section
            style={{
              background: "rgba(20, 28, 22, 0.8)",
              border: "1px solid var(--line)",
              borderRadius: "6px",
              padding: "18px",
            }}
          >
            <h3 style={{ margin: "0 0 8px", color: "var(--gold-light)", fontSize: "1.15rem" }}>
              Ledtrådsutdelning (L01–L10 & Reserver R01–R05)
            </h3>
            <p style={{ margin: "0 0 16px", fontSize: "0.85rem", color: "var(--dim)" }}>
              Avslöja och dölj ledtrådar efter behov. Dolda kort försvinner omedelbart från spelarnas mobiler.
            </p>

            <ClueGroup
              title="Akt I – Grundläggande fynd (L01–L02)"
              clues={act1Clues}
              onToggle={handleToggleClue}
              busy={busy}
              mode={mode}
            />
            <ClueGroup
              title="Akt II – Gården & Serveringen (L03–L08)"
              clues={act2Clues}
              onToggle={handleToggleClue}
              busy={busy}
              mode={mode}
            />
            <ClueGroup
              title="Akt III – Avslagsbeslut & Kanslibrev (L09–L10)"
              clues={act3Clues}
              onToggle={handleToggleClue}
              busy={busy}
              mode={mode}
            />
            <ClueGroup
              title="Reservledtrådar (R01–R05, vid behov)"
              clues={reserveClues}
              onToggle={handleToggleClue}
              busy={busy}
              mode={mode}
            />
          </section>

          {/* Roles Management */}
          <section
            style={{
              background: "rgba(20, 28, 22, 0.8)",
              border: "1px solid var(--line)",
              borderRadius: "6px",
              padding: "18px",
            }}
          >
            <h3 style={{ margin: "0 0 8px", color: "var(--gold-light)", fontSize: "1.15rem" }}>
              Gästernas rollkort ({roles.filter((r: any) => r.claimed).length} av {roles.length} låsta)
            </h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                gap: "10px",
              }}
            >
              {roles.map((r: any) => (
                <div
                  key={r.id}
                  style={{
                    background: r.claimed ? "rgba(35, 45, 38, 0.8)" : "#141815",
                    border: `1px solid ${r.claimed ? "var(--gold)" : "var(--line)"}`,
                    borderRadius: "4px",
                    padding: "10px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <h4 style={{ margin: "0 0 2px", color: "var(--gold-light)", fontSize: "0.95rem" }}>
                      {r.name}
                    </h4>
                    <span style={{ fontSize: "0.75rem", color: r.claimed ? "#6ee7b7" : "var(--dim)" }}>
                      {r.claimed ? "● Låst på enhet" : "○ Ledig"}
                    </span>
                  </div>
                  {r.claimed && (
                    <button
                      type="button"
                      className="button-quiet"
                      style={{ fontSize: "0.75rem", padding: "4px 8px", minHeight: "30px" }}
                      onClick={() => handleReleaseRole(r.id, r.name)}
                      disabled={busy}
                    >
                      Frigör
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Danger Zone: Game Reset */}
          <section
            style={{
              background: "rgba(40, 15, 18, 0.9)",
              border: "1px solid #c93b4a",
              borderRadius: "6px",
              padding: "18px",
            }}
          >
            <h3 style={{ margin: "0 0 8px", color: "#ffa3ad", fontSize: "1.15rem" }}>
              Riskzon: Total återställning av {mode.toUpperCase()}
            </h3>
            <p style={{ margin: "0 0 12px", fontSize: "0.85rem", color: "#ffd0b8" }}>
              Raderar alla låsta roller, ledtrådsstatusar, röstsedlar och återställer spelet till generation {gameState.generation + 1}. Kräver dubbel bekräftelse.
            </p>
            <button
              type="button"
              className="button-primary"
              style={{ background: "#781824", borderColor: "#e66074", padding: "10px 18px" }}
              onClick={() => setResetModalOpen(true)}
            >
              Återställ hela spelet ({mode.toUpperCase()})…
            </button>
          </section>
        </div>
      ) : (
        /* MANUS & FACIT TAB */
        <div style={{ background: "rgba(20, 26, 22, 0.9)", border: "1px solid var(--gold)", borderRadius: "6px", padding: "20px" }}>
          {manus ? (
            <div>
              {/* Manuscript Page Switcher */}
              <div style={{ display: "flex", gap: "6px", overflowX: "auto", paddingBottom: "12px", borderBottom: "1px solid var(--line)" }}>
                {manus.pages.map((p: any) => (
                  <button
                    key={p.page}
                    type="button"
                    className={manusPage === p.page ? "button-primary" : "button-quiet"}
                    style={{ padding: "6px 12px", fontSize: "0.82rem" }}
                    onClick={() => setManusPage(p.page)}
                  >
                    Sida {p.page}
                  </button>
                ))}
              </div>

              {/* Manuscript Page Content */}
              <div style={{ marginTop: "16px", whiteSpace: "pre-line", lineHeight: "1.7", fontSize: "0.95rem", color: "var(--parchment)" }}>
                {manus.pages.find((p: any) => p.page === manusPage)?.text}
              </div>

              {/* Secret GM Map preview */}
              <div style={{ marginTop: "28px", borderTop: "2px solid var(--gold)", paddingTop: "18px" }}>
                <h3 style={{ color: "var(--gold-light)", margin: "0 0 10px" }}>
                  Hemlig spelledarkarta (med förflyttningsspår)
                </h3>
                <img
                  src={manus.secretMapUrl}
                  alt="Hemlig spelledarkarta"
                  style={{ width: "100%", maxHeight: "550px", objectFit: "contain", border: "1px solid var(--gold)", borderRadius: "4px" }}
                />
              </div>
            </div>
          ) : (
            <p>Laddar manus…</p>
          )}
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {resetModalOpen && (
        <div className="dialog-backdrop">
          <div className="confirmation-dialog" style={{ borderColor: "#e66074" }}>
            <p className="eyebrow" style={{ color: "#ffa3ad" }}>DUBBEL BEKRÄFTELSE KRÄVS</p>
            <h2 style={{ color: "#ffccd4" }}>Återställ hela spelet ({mode.toUpperCase()})?</h2>
            <p>
              Alla 13 rollkort nollställs, alla ledtrådar döljs och alla inlämnade röstsedlar raderas permanent.
            </p>
            <p style={{ margin: "14px 0", fontSize: "0.85rem", color: "#edd8a6" }}>
              Skriv exakt <strong>ÅTERSTÄLL {mode.toUpperCase()}</strong> i rutan nedan:
            </p>
            <input
              type="text"
              className="gate-input"
              style={{ width: "100%", textAlign: "center", marginBottom: "16px" }}
              value={resetConfirmation}
              onChange={(e) => setResetConfirmation(e.target.value)}
              placeholder={`ÅTERSTÄLL ${mode.toUpperCase()}`}
            />
            <div className="dialog-actions">
              <button
                type="button"
                className="button-quiet"
                onClick={() => {
                  setResetModalOpen(false);
                  setResetConfirmation("");
                }}
              >
                Avbryt
              </button>
              <button
                type="button"
                className="button-primary"
                style={{ background: "#781824", borderColor: "#e66074" }}
                onClick={handleResetGame}
                disabled={resetConfirmation.trim() !== `ÅTERSTÄLL ${mode.toUpperCase()}` || busy}
              >
                Bekräfta återställning
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ClueGroup({
  title,
  clues,
  onToggle,
  busy,
  mode,
}: {
  title: string;
  clues: any[];
  onToggle: (id: string, current: boolean) => void;
  busy: boolean;
  mode: string;
}) {
  return (
    <div style={{ marginBottom: "18px" }}>
      <h4 style={{ color: "var(--gold-light)", margin: "0 0 8px", fontSize: "0.95rem" }}>
        {title}
      </h4>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "8px" }}>
        {clues.map((c) => (
          <div
            key={c.id}
            style={{
              background: c.revealed ? "rgba(35, 45, 38, 0.9)" : "#131714",
              border: `1px solid ${c.revealed ? "var(--gold)" : "var(--line)"}`,
              borderRadius: "4px",
              padding: "10px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <span style={{ fontSize: "0.72rem", color: "var(--gold)" }}>{c.id}</span>
              <h5 style={{ margin: "2px 0 0", fontSize: "0.92rem", color: "var(--parchment)" }}>
                {c.title}
              </h5>
            </div>
            <button
              type="button"
              className={c.revealed ? "button-primary" : "button-quiet"}
              style={{ padding: "6px 12px", fontSize: "0.78rem", minHeight: "34px" }}
              onClick={() => onToggle(c.id, c.revealed)}
              disabled={busy}
            >
              {c.revealed ? "✓ Synlig" : "Dold"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

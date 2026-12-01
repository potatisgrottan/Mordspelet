"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import type {
  RoleId,
  PrivateRoleCard,
  RoleCatalogueItem,
  ClueIndexItem,
  GameStateDTO,
} from "@/lib/types";

interface Props {
  roleId: RoleId;
  roleData: RoleCatalogueItem;
  privateCard: PrivateRoleCard;
  mode?: "live" | "test";
}

type TabKey = "min-roll" | "ledtradar" | "karta" | "gaster" | "rosta";

interface ClueWithDetails extends ClueIndexItem {
  subtitle?: string;
  text?: string;
  revealed?: boolean;
  imageUrl?: string;
}

export default function PlayerApp({
  roleId,
  roleData,
  privateCard,
  mode = "live",
}: Props) {
  const [activeTab, setActiveTab] = useState<TabKey>("min-roll");
  const [gameState, setGameState] = useState<GameStateDTO | null>(null);
  const [clues, setClues] = useState<ClueWithDetails[]>([]);
  const [guests, setGuests] = useState<RoleCatalogueItem[]>([]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesText, setRulesText] = useState("");
  const [isOffline, setIsOffline] = useState(false);

  // Accordion open sections (default: alibi open)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    alibi: true,
  });

  // Clue zoom modal
  const [selectedClue, setSelectedClue] = useState<ClueWithDetails | null>(null);
  const [readClues, setReadClues] = useState<Set<string>>(new Set());
  const [newClueToast, setNewClueToast] = useState(false);
  const prevCluesCount = useRef(0);

  // Map zoom and fullscreen lightbox
  const [mapZoom, setMapZoom] = useState(1);
  const [mapFullscreen, setMapFullscreen] = useState(false);

  // Voting state
  const [votingCandidates, setVotingCandidates] = useState<
    { id: RoleId; characterId?: string; name: string; realName: string; title: string; portrait: string }[]
  >([]);
  const [selectedCandidates, setSelectedCandidates] = useState<RoleId[]>([]);
  const [voteSubmitted, setVoteSubmitted] = useState(false);
  const [voteConfirmModal, setVoteConfirmModal] = useState(false);
  const [voteBusy, setVoteBusy] = useState(false);
  const [voteError, setVoteError] = useState("");

  // Final data state
  const [finalData, setFinalData] = useState<{
    revealed: boolean;
    outcome?: "vinst" | "oavgjort" | "förlust";
    accusation?: { id: string; name: string; realName: string }[];
    correctCandidates?: { id: string; name: string; realName: string }[];
    finalScript?: string;
    timeline?: string;
    evidenceChains?: string;
    santaPortraits?: string[];
  } | null>(null);

  // Poll state and sync
  useEffect(() => {
    let mounted = true;

    async function syncState() {
      try {
        const [stateRes, cluesRes, voteRes] = await Promise.all([
          fetch(`/api/game/${mode}/state`, { cache: "no-store" }),
          fetch(`/api/game/${mode}/clues`, { cache: "no-store" }),
          fetch(`/api/game/${mode}/vote`, { cache: "no-store" }),
        ]);

        if (stateRes.status === 401 || stateRes.status === 409) {
          // Game was reset or role released
          window.location.replace(`/?mode=${mode}`);
          return;
        }

        if (stateRes.ok && mounted) {
          const stateData: GameStateDTO = await stateRes.json();
          setGameState(stateData);
          setIsOffline(false);

          // If role was released by GM, redirect
          if (stateData.myRole && stateData.myRole !== roleId) {
            window.location.replace(`/?mode=${mode}`);
            return;
          }

          if (stateData.finalRevealed) {
            // Fetch final details
            try {
              const fRes = await fetch(`/api/game/${mode}/final`, { cache: "no-store" });
              if (fRes.ok && mounted) {
                const fData = await fRes.json();
                setFinalData(fData);
              }
            } catch {}
          }
        }

        if (cluesRes.ok && mounted) {
          const cluesData: ClueWithDetails[] = await cluesRes.json();
          // Detect new clues revealed by GM
          if (prevCluesCount.current > 0 && cluesData.length > prevCluesCount.current) {
            setNewClueToast(true);
            setTimeout(() => {
              if (mounted) setNewClueToast(false);
            }, 6000);
          }
          prevCluesCount.current = cluesData.length;
          setClues(cluesData);

          // If selected clue was hidden by GM, close modal
          if (selectedClue && !cluesData.some((c) => c.id === selectedClue.id)) {
            setSelectedClue(null);
          }
        }

        if (voteRes.ok && mounted) {
          const voteData = await voteRes.json();
          if (voteData.open) {
            setVotingCandidates(voteData.candidates || []);
            setVoteSubmitted(Boolean(voteData.submitted));
          } else {
            setVotingCandidates([]);
          }
        }
      } catch {
        if (mounted) setIsOffline(true);
      }
    }

    syncState();
    const interval = setInterval(syncState, 5000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [mode, roleId, selectedClue]);

  // Load guests catalogue and rules once
  useEffect(() => {
    let mounted = true;
    fetch(`/api/game/${mode}/catalogue`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (mounted) setGuests(data);
      })
      .catch(() => {});

    fetch(`/api/game/${mode}/rules`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { text: "" }))
      .then((data) => {
        if (mounted) setRulesText(data.text);
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [mode]);

  function toggleSection(key: string) {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function openClueModal(clue: ClueWithDetails) {
    setSelectedClue(clue);
    setReadClues((prev) => new Set(prev).add(clue.id));
  }

  function toggleCandidateSelection(candidateId: RoleId) {
    if (voteSubmitted) return;
    setSelectedCandidates((prev) =>
      prev.includes(candidateId)
        ? prev.filter((id) => id !== candidateId)
        : [...prev, candidateId]
    );
  }

  async function submitBallot() {
    if (selectedCandidates.length === 0 || voteBusy || voteSubmitted) return;
    setVoteBusy(true);
    setVoteError("");

    try {
      if (!gameState?.activeRound) {
        throw new Error("Ingen öppen röstomgång hittades.");
      }

      const res = await fetch(`/api/game/${mode}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundId: gameState.activeRound.id,
          choices: selectedCandidates,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Kunde inte registrera rösten.");
      }

      setVoteSubmitted(true);
      setVoteConfirmModal(false);
    } catch (err: unknown) {
      setVoteError(err instanceof Error ? err.message : "Ett fel uppstod vid röstningen.");
    } finally {
      setVoteBusy(false);
    }
  }

  const unreadCluesCount = clues.filter((c) => !readClues.has(c.id)).length;
  const isVotingOpen = Boolean(gameState?.activeRound && !voteSubmitted);

  return (
    <div className="player-page">
      {/* Offline Alert */}
      {isOffline && (
        <div
          role="status"
          style={{
            background: "#7a4115",
            color: "#ffeed6",
            textAlign: "center",
            padding: "8px",
            fontSize: "0.82rem",
            borderBottom: "1px solid #d48b3b",
          }}
        >
          Anslutningen är tillfälligt bruten. Återansluter automatiskt…
        </div>
      )}

      {/* Header */}
      <header className="player-header">
        <div>
          <p className="eyebrow" style={{ margin: 0, fontSize: "0.65rem" }}>
            BJÄLLERHOLM · 1887
          </p>
          <h1>{roleData.name}</h1>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <span className="player-act-badge">
            Akt {gameState?.act || 1}
          </span>
          <button
            type="button"
            className="button-quiet"
            style={{ padding: "4px 8px", fontSize: "0.75rem", minHeight: "32px" }}
            onClick={() => setRulesOpen(true)}
          >
            Regler
          </button>
        </div>
      </header>

      {/* New Clue Notification Toast */}
      {newClueToast && (
        <div
          role="status"
          className="clue-toast"
          onClick={() => {
            setActiveTab("ledtradar");
            setNewClueToast(false);
          }}
        >
          <span aria-hidden="true">✨</span>
          <span>En ny ledtråd har avslöjats på herrgården! Klicka här för att granska den.</span>
        </div>
      )}

      {/* Main Content Body */}
      <main style={{ maxWidth: "800px", margin: "0 auto", padding: "16px" }}>
        {/* TAB 1: MIN ROLL */}
        {activeTab === "min-roll" && (
          <section aria-label="Min roll">
            {/* Member portrait banner */}
            <div
              style={{
                display: "flex",
                gap: "12px",
                margin: "12px 0 20px",
                overflowX: "auto",
                paddingBottom: "8px",
              }}
            >
              {roleData.members.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: "flex",
                    gap: "10px",
                    background: "rgba(20, 30, 24, 0.7)",
                    border: "1px solid var(--line)",
                    borderRadius: "6px",
                    padding: "8px",
                    alignItems: "center",
                    minWidth: "220px",
                    flex: 1,
                  }}
                >
                  <img
                    src={`/api/game/${mode}/assets/portrait/${m.id}`}
                    alt={`Porträtt av ${m.name}`}
                    style={{
                      width: "56px",
                      height: "70px",
                      objectFit: "cover",
                      borderRadius: "3px",
                      border: "1px solid var(--gold)",
                    }}
                  />
                  <div>
                    <h4 style={{ margin: "0 0 2px", color: "var(--gold-light)", fontSize: "0.95rem" }}>
                      {m.name}
                    </h4>
                    <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--dim)" }}>
                      {m.title}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Public intro helper */}
            <div
              style={{
                background: "rgba(104, 31, 44, 0.2)",
                border: "1px solid var(--wine)",
                borderRadius: "6px",
                padding: "14px 16px",
                marginBottom: "20px",
              }}
            >
              <h3 style={{ margin: "0 0 6px", fontSize: "0.95rem", color: "var(--gold-light)" }}>
                Att använda i din presentation
              </h3>
              <p style={{ margin: 0, fontSize: "0.88rem", fontStyle: "italic", color: "#f2dfca" }}>
                {roleData.publicIntroduction}
              </p>
            </div>

            <h3 style={{ fontSize: "1.1rem", color: "var(--gold-light)", margin: "24px 0 12px" }}>
              Dina hemliga uppgifter
            </h3>

            {/* 6 Expandable Sections */}
            {privateCard.sections.map((sec) => {
              const isOpen = Boolean(openSections[sec.key]);
              const isSecret = sec.key === "secrets" || sec.key === "actualActions";

              return (
                <div
                  key={sec.key}
                  className={`accordion-item ${isSecret ? "secret-item" : ""}`}
                >
                  <button
                    type="button"
                    className="accordion-header"
                    onClick={() => toggleSection(sec.key)}
                    aria-expanded={isOpen}
                  >
                    <span>
                      {isSecret && <span style={{ marginRight: "8px", color: "var(--gold)" }}>✧</span>}
                      {sec.heading}
                    </span>
                    <span aria-hidden="true" style={{ fontSize: "1.2rem", transform: isOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s" }}>
                      ⌄
                    </span>
                  </button>
                  {isOpen && (
                    <div className="accordion-body">
                      {sec.text}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* TAB 2: LEDTRÅDAR */}
        {activeTab === "ledtradar" && (
          <section aria-label="Ledtrådar">
            <h2 style={{ fontSize: "1.3rem", color: "var(--gold-light)", margin: "8px 0 16px" }}>
              Avslöjade ledtrådar ({clues.length})
            </h2>

            {clues.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "48px 16px",
                  background: "rgba(20, 26, 22, 0.6)",
                  border: "1px dashed var(--line)",
                  borderRadius: "6px",
                }}
              >
                <p className="eyebrow" style={{ color: "var(--dim)" }}>INGA LEDTRÅDAR ÄN</p>
                <p style={{ margin: "8px 0 0", color: "#dfceb8" }}>
                  Spelledaren har inte delat ut några ledtrådar än. De dyker upp här så fort de avslöjas.
                </p>
              </div>
            ) : (
              <div className="clue-grid">
                {clues.map((clue) => {
                  const isUnread = !readClues.has(clue.id);
                  return (
                    <div key={clue.id} className="clue-card">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span className="eyebrow" style={{ fontSize: "0.65rem" }}>
                          KORT {clue.id}
                        </span>
                        {isUnread && (
                          <span
                            style={{
                              background: "var(--wine)",
                              color: "white",
                              fontSize: "0.65rem",
                              fontWeight: "bold",
                              padding: "2px 6px",
                              borderRadius: "4px",
                            }}
                          >
                            NY
                          </span>
                        )}
                      </div>

                      <h3 style={{ margin: "2px 0 0", fontSize: "1.05rem", color: "var(--gold-light)" }}>
                        {clue.title}
                      </h3>

                      <img
                        src={`/api/game/${mode}/clues/${clue.id}/image`}
                        alt={`Ledtråd ${clue.id}`}
                        className="clue-image-thumb"
                        loading="lazy"
                      />

                      <button
                        type="button"
                        className="button-primary"
                        style={{ marginTop: "auto", fontSize: "0.82rem", minHeight: "38px" }}
                        onClick={() => openClueModal(clue)}
                      >
                        Granska och zooma ›
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: KARTA */}
        {activeTab === "karta" && (
          <section aria-label="Karta">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "8px", margin: "8px 0 12px" }}>
              <h2 style={{ fontSize: "1.3rem", color: "var(--gold-light)", margin: 0 }}>
                Bjällerholms herrgård
              </h2>
              <div className="map-toolbar">
                <button
                  type="button"
                  className="button-quiet map-tool-btn"
                  onClick={() => setMapZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}
                  disabled={mapZoom <= 1}
                  aria-label="Zooma ut"
                >
                  −
                </button>
                <span className="map-zoom-label">{Math.round(mapZoom * 100)}%</span>
                <button
                  type="button"
                  className="button-quiet map-tool-btn"
                  onClick={() => setMapZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
                  disabled={mapZoom >= 2.5}
                  aria-label="Zooma in"
                >
                  +
                </button>
                {mapZoom !== 1 && (
                  <button
                    type="button"
                    className="button-quiet map-tool-btn"
                    onClick={() => setMapZoom(1)}
                    aria-label="Återställ zoom"
                  >
                    ↺ 100%
                  </button>
                )}
                <button
                  type="button"
                  className="button-primary map-tool-btn-fs"
                  onClick={() => setMapFullscreen(true)}
                >
                  ⛶ Helskärm
                </button>
              </div>
            </div>

            <p style={{ fontSize: "0.88rem", color: "var(--dim)", margin: "0 0 16px" }}>
              Översiktskarta över godset och gårdsplanen. Orientera dig mellan salongen, matsalen och den dekorativa julsläden.
            </p>

            <div
              className="map-frame"
              style={{
                border: "2px solid var(--gold)",
                borderRadius: "6px",
                overflow: "auto",
                background: "#0e1310",
                boxShadow: "0 8px 24px rgba(0,0,0,0.7)",
                maxHeight: "70vh",
                position: "relative",
              }}
            >
              <div
                style={{
                  width: `${mapZoom * 100}%`,
                  transition: "width 0.2s ease-out",
                  margin: "0 auto",
                  cursor: mapZoom > 1 ? "grab" : "zoom-in",
                }}
                onClick={() => {
                  if (mapZoom === 1) setMapZoom(1.5);
                }}
              >
                <img
                  src={`/api/game/${mode}/assets/image/karta`}
                  alt="Spelarkarta över Bjällerholms herrgård"
                  style={{ width: "100%", height: "auto", display: "block" }}
                />
              </div>
            </div>

            {/* Fullscreen Map Lightbox Modal */}
            {mapFullscreen && (
              <div
                className="map-fullscreen-modal"
                role="dialog"
                aria-modal="true"
                aria-label="Karta i helskärm"
              >
                <div className="map-fs-header">
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span style={{ color: "var(--gold-light)", fontWeight: "bold" }}>
                      Bjällerholms herrgård · Karta
                    </span>
                    <span className="map-zoom-label">{Math.round(mapZoom * 100)}%</span>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className="button-quiet map-tool-btn"
                      onClick={() => setMapZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}
                      disabled={mapZoom <= 1}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="button-quiet map-tool-btn"
                      onClick={() => setMapZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
                      disabled={mapZoom >= 3}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="button-primary"
                      style={{ padding: "6px 14px", minHeight: "36px" }}
                      onClick={() => setMapFullscreen(false)}
                    >
                      Stäng ✕
                    </button>
                  </div>
                </div>
                <div className="map-fs-body">
                  <div
                    style={{
                      width: `${mapZoom * 100}%`,
                      maxWidth: mapZoom === 1 ? "1200px" : "none",
                      margin: "auto",
                      transition: "width 0.2s ease-out",
                    }}
                  >
                    <img
                      src={`/api/game/${mode}/assets/image/karta`}
                      alt="Spelarkarta över Bjällerholms herrgård (helskärm)"
                      style={{ width: "100%", height: "auto", display: "block", border: "1px solid var(--gold)" }}
                    />
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 4: GÄSTER */}
        {activeTab === "gaster" && (
          <section aria-label="Herrgårdens gäster">
            <h2 style={{ fontSize: "1.3rem", color: "var(--gold-light)", margin: "8px 0 16px" }}>
              Gästgalleri ({guests.flatMap((g) => g.members).length} gäster)
            </h2>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                gap: "14px",
              }}
            >
              {guests.flatMap((g) =>
                g.members.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      border: "1px solid var(--line)",
                      background: "rgba(22, 28, 24, 0.8)",
                      borderRadius: "6px",
                      padding: "10px",
                      display: "flex",
                      gap: "12px",
                      alignItems: "center",
                    }}
                  >
                    <img
                      src={`/api/game/${mode}/assets/portrait/${m.id}`}
                      alt={`Porträtt av ${m.name}`}
                      style={{
                        width: "65px",
                        height: "82px",
                        objectFit: "cover",
                        border: "1px solid var(--gold)",
                        borderRadius: "3px",
                        flexShrink: 0,
                      }}
                    />
                    <div>
                      <h4 style={{ margin: "0 0 2px", color: "var(--gold-light)", fontSize: "0.98rem" }}>
                        {m.name} {m.realName ? `(${m.realName})` : ""}
                      </h4>
                      <p style={{ margin: "0 0 4px", fontSize: "0.75rem", color: "var(--dim)" }}>
                        {m.title}
                      </p>
                      <p style={{ margin: 0, fontSize: "0.76rem", color: "#ded0bd", lineHeight: "1.35" }}>
                        {m.background}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* TAB 5: RÖSTA & FINAL */}
        {activeTab === "rosta" && (
          <section aria-label="Omröstning">
            {/* If Final revealed */}
            {finalData?.revealed ? (
              <div
                style={{
                  background: "radial-gradient(circle at 50% 0%, #3d151c, #1a1e1b 80%)",
                  border: "2px solid var(--gold)",
                  borderRadius: "8px",
                  padding: "24px 20px",
                  boxShadow: "0 10px 40px rgba(0,0,0,0.8)",
                }}
              >
                <p className="eyebrow">FINAL & RESULTAT</p>
                <h2 style={{ fontSize: "1.8rem", color: "var(--gold-light)", margin: "8px 0" }}>
                  {finalData.outcome === "vinst"
                    ? "GRATTIS – NI LÖSTE MORDGÅTAN!"
                    : finalData.outcome === "oavgjort"
                    ? "OAVGJORT – DELVIS RÄTT!"
                    : "TYVÄRR – MÖRDARNA KOM UNDAN!"}
                </h2>

                <p style={{ fontSize: "1.05rem", fontStyle: "italic", color: "#f2dfca" }}>
                  {finalData.finalScript}
                </p>

                <div style={{ marginTop: "20px", borderTop: "1px solid var(--line)", paddingTop: "16px" }}>
                  <h3 style={{ color: "var(--gold-light)", margin: "0 0 10px", fontSize: "1.1rem" }}>
                    Rätt skyldiga enligt facit:
                  </h3>
                  <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                    {finalData.correctCandidates?.map((c) => (
                      <span
                        key={c.id}
                        style={{
                          background: "#243328",
                          border: "1px solid var(--gold)",
                          padding: "6px 12px",
                          borderRadius: "4px",
                          fontWeight: "bold",
                          color: "var(--gold-light)",
                        }}
                      >
                        {c.name} {c.realName ? `(${c.realName})` : ""}
                      </span>
                    ))}
                  </div>
                </div>

                {finalData.santaPortraits && (
                  <div style={{ marginTop: "24px", display: "flex", gap: "16px", justifyContent: "center" }}>
                    {finalData.santaPortraits.map((p, idx) => (
                      <img
                        key={idx}
                        src={p}
                        alt="Tomteporträtt"
                        style={{
                          width: "120px",
                          height: "150px",
                          objectFit: "cover",
                          border: "2px solid var(--gold)",
                          borderRadius: "4px",
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : votingCandidates.length > 0 ? (
              <div>
                <p className="eyebrow">HEMLIG RÖSTSEDEL</p>
                <h2 style={{ fontSize: "1.4rem", color: "var(--gold-light)", margin: "6px 0 10px" }}>
                  Vem mördade tomten?
                </h2>
                <p style={{ color: "#ded0bd", fontSize: "0.92rem", margin: "0 0 16px" }}>
                  Klicka i den eller dem du tror är skyldiga. Varje markerad kandidat får en röst. (Din egen roll visas inte).
                </p>

                {voteSubmitted ? (
                  <div
                    style={{
                      background: "rgba(32, 60, 42, 0.8)",
                      border: "2px solid #55a86d",
                      borderRadius: "6px",
                      padding: "24px 20px",
                      textAlign: "center",
                    }}
                  >
                    <span style={{ fontSize: "2rem", color: "#6fe38f" }}>✓</span>
                    <h3 style={{ margin: "8px 0", color: "#6fe38f" }}>
                      Din röstsedel är förseglad och registrerad
                    </h3>
                    <p style={{ margin: 0, color: "#d6ebd9", fontSize: "0.9rem" }}>
                      Vänta tills spelledaren stänger omgången och presenterar herrgårdens sammanräkning.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="voting-grid">
                      {votingCandidates.map((cand) => {
                        const isSelected = selectedCandidates.includes(cand.id);
                        return (
                          <div
                            key={cand.id}
                            className={`candidate-card ${isSelected ? "selected" : ""}`}
                            onClick={() => toggleCandidateSelection(cand.id)}
                            role="checkbox"
                            aria-checked={isSelected}
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === " " || e.key === "Enter") {
                                e.preventDefault();
                                toggleCandidateSelection(cand.id);
                              }
                            }}
                          >
                            <span className="candidate-checkbox" aria-hidden="true">
                              {isSelected ? "✓" : ""}
                            </span>
                            <img
                              src={`/api/game/${mode}/assets/portrait/${cand.characterId || cand.id}`}
                              alt={`Porträtt av ${cand.name}`}
                              className="candidate-thumb"
                            />
                            <div>
                              <h4 style={{ margin: "0 0 2px", color: "var(--gold-light)", fontSize: "0.96rem" }}>
                                {cand.name} {cand.realName ? `(${cand.realName})` : ""}
                              </h4>
                              <p style={{ margin: 0, fontSize: "0.74rem", color: "var(--dim)" }}>
                                {cand.title}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div style={{ marginTop: "20px", textAlign: "center" }}>
                      <button
                        type="button"
                        className="button-primary"
                        style={{ width: "100%", maxWidth: "400px", padding: "14px", fontSize: "1rem" }}
                        disabled={selectedCandidates.length === 0}
                        onClick={() => setVoteConfirmModal(true)}
                      >
                        Granska och lås min röst ({selectedCandidates.length} valda)
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : gameState?.publishedResults ? (
              <div>
                <p className="eyebrow">OFFENTLIGT RESULTAT</p>
                <h2 style={{ fontSize: "1.4rem", color: "var(--gold-light)", margin: "6px 0 12px" }}>
                  Sammanräkning från omgång {gameState.publishedResults.roundNo}
                </h2>
                <p style={{ fontSize: "0.88rem", color: "var(--dim)", margin: "0 0 16px" }}>
                  {gameState.publishedResults.submitted} av {gameState.publishedResults.eligible} röstberättigade lämnade in sina röstsedlar.
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {gameState.publishedResults.counts.map((c, i) => (
                    <div
                      key={c.candidateId}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        background: i < 2 ? "rgba(104, 31, 44, 0.45)" : "rgba(20, 26, 22, 0.7)",
                        border: i < 2 ? "1px solid var(--gold)" : "1px solid var(--line)",
                        padding: "10px 14px",
                        borderRadius: "6px",
                        gap: "12px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <img
                          src={`/api/game/${mode}/assets/portrait/${c.candidateId}`}
                          alt=""
                          style={{
                            width: "46px",
                            height: "58px",
                            objectFit: "cover",
                            borderRadius: "3px",
                            border: "1px solid var(--gold)",
                            flexShrink: 0,
                          }}
                        />
                        <div>
                          <div style={{ fontWeight: i < 2 ? "bold" : "normal", color: "var(--gold-light)", fontSize: "1rem" }}>
                            {c.name || c.candidateId} {c.realName ? `(${c.realName})` : ""}
                          </div>
                          {c.title && (
                            <div style={{ fontSize: "0.76rem", color: "var(--dim)" }}>
                              {c.title}
                            </div>
                          )}
                        </div>
                      </div>
                      <span style={{ fontSize: "1.1rem", fontWeight: "bold", color: "var(--parchment)", whiteSpace: "nowrap" }}>
                        {c.count} {c.count === 1 ? "röst" : "röster"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div
                style={{
                  textAlign: "center",
                  padding: "48px 16px",
                  background: "rgba(20, 26, 22, 0.6)",
                  border: "1px dashed var(--line)",
                  borderRadius: "6px",
                }}
              >
                <p className="eyebrow">OMRÖSTNING EJ ÖPPEN</p>
                <h3 style={{ margin: "8px 0 10px", color: "var(--gold-light)" }}>
                  Spelledaren har inte öppnat omröstningen än
                </h3>
                <p style={{ margin: 0, color: "#dfceb8", fontSize: "0.9rem" }}>
                  Diskutera alibin och undersök ledtrådar under tiden. Fliken lyser upp när röstningen startar.
                </p>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Clue Zoom Modal */}
      {selectedClue && (
        <div
          className="clue-zoom-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clue-zoom-title"
        >
          <div className="clue-zoom-header">
            <div>
              <p className="eyebrow" style={{ margin: 0, fontSize: "0.68rem" }}>
                KORT {selectedClue.id} · {selectedClue.type === "ordinary" ? "ORDINARIE" : "RESERV"}
              </p>
              <h2 id="clue-zoom-title" style={{ margin: 0, fontSize: "1.3rem", color: "var(--gold-light)" }}>
                {selectedClue.title}
              </h2>
            </div>
            <button
              type="button"
              className="button-primary"
              style={{ minHeight: "36px", padding: "6px 14px" }}
              onClick={() => setSelectedClue(null)}
            >
              Stäng ✕
            </button>
          </div>

          <div className="clue-zoom-content">
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center" }}>
              <img
                src={`/api/game/${mode}/clues/${selectedClue.id}/image`}
                alt={`Ledtråd ${selectedClue.id}`}
                className="clue-zoom-image"
              />
            </div>
            <div className="clue-zoom-text">
              <h4 style={{ margin: "0 0 10px", color: "var(--gold-light)", fontSize: "1.05rem" }}>
                Läsbar textkopia
              </h4>
              {selectedClue.text || "Ingen ytterligare text."}
            </div>
          </div>
        </div>
      )}

      {/* Vote Confirmation Modal */}
      {voteConfirmModal && (
        <div
          className="dialog-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !voteBusy) setVoteConfirmModal(false);
          }}
        >
          <div
            className="confirmation-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-vote-title"
          >
            <p className="eyebrow">BEKRÄFTA DINA VAL</p>
            <h2 id="confirm-vote-title">Är du säker på dina misstänkta?</h2>
            <p>
              Du har markerat {selectedCandidates.length} kandidat(er):
            </p>
            <div style={{ margin: "14px 0", textAlign: "left", background: "#111613", padding: "10px", borderRadius: "4px" }}>
              {selectedCandidates.map((id) => {
                const c = votingCandidates.find((cand) => cand.id === id);
                return (
                  <div key={id} style={{ color: "var(--gold-light)", margin: "4px 0" }}>
                    • {c?.name} {c?.realName ? `(${c.realName})` : ""}
                  </div>
                );
              })}
            </div>
            <p style={{ fontStyle: "italic", color: "var(--dim)", fontSize: "0.85rem" }}>
              När du trycker på bekräfta kan din röstsedel inte ändras.
            </p>

            {voteError && (
              <p role="alert" className="error-message" style={{ margin: "12px 0" }}>
                {voteError}
              </p>
            )}

            <div className="dialog-actions">
              <button
                type="button"
                className="button-quiet"
                onClick={() => setVoteConfirmModal(false)}
                disabled={voteBusy}
              >
                Ändra val
              </button>
              <button
                type="button"
                className="button-primary"
                onClick={submitBallot}
                disabled={voteBusy}
              >
                {voteBusy ? "Registrerar…" : "Bekräfta och lås röst"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rules Modal */}
      {rulesOpen && (
        <div
          className="dialog-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRulesOpen(false);
          }}
        >
          <div
            className="confirmation-dialog"
            style={{ maxWidth: "650px", textAlign: "left", maxHeight: "80vh", overflowY: "auto" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h2 style={{ margin: 0, fontSize: "1.4rem", color: "var(--gold-light)" }}>Regelbok</h2>
              <button
                type="button"
                className="button-quiet"
                style={{ padding: "4px 10px", minHeight: "32px" }}
                onClick={() => setRulesOpen(false)}
              >
                Stäng ✕
              </button>
            </div>
            <div style={{ whiteSpace: "pre-line", fontSize: "0.88rem", lineHeight: "1.7", color: "var(--parchment)" }}>
              {rulesText}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation */}
      <nav className="bottom-nav" aria-label="Spelnavigation">
        <button
          type="button"
          className={`nav-tab-button ${activeTab === "min-roll" ? "active" : ""}`}
          onClick={() => setActiveTab("min-roll")}
        >
          <span style={{ fontSize: "1.2rem" }} aria-hidden="true">📜</span>
          <span>Min roll</span>
        </button>

        <button
          type="button"
          className={`nav-tab-button ${activeTab === "ledtradar" ? "active" : ""}`}
          onClick={() => setActiveTab("ledtradar")}
        >
          <span style={{ fontSize: "1.2rem" }} aria-hidden="true">🔍</span>
          <span>Ledtrådar</span>
          {unreadCluesCount > 0 && (
            <span className="nav-badge">{unreadCluesCount}</span>
          )}
        </button>

        <button
          type="button"
          className={`nav-tab-button ${activeTab === "karta" ? "active" : ""}`}
          onClick={() => setActiveTab("karta")}
        >
          <span style={{ fontSize: "1.2rem" }} aria-hidden="true">🗺️</span>
          <span>Karta</span>
        </button>

        <button
          type="button"
          className={`nav-tab-button ${activeTab === "gaster" ? "active" : ""}`}
          onClick={() => setActiveTab("gaster")}
        >
          <span style={{ fontSize: "1.2rem" }} aria-hidden="true">👥</span>
          <span>Gäster</span>
        </button>

        <button
          type="button"
          className={`nav-tab-button ${activeTab === "rosta" ? "active" : ""} ${
            isVotingOpen ? "voting-open" : ""
          }`}
          onClick={() => setActiveTab("rosta")}
        >
          <span className="nav-icon" style={{ fontSize: "1.2rem" }} aria-hidden="true">🗳️</span>
          <span>{finalData?.revealed ? "Final" : "Rösta"}</span>
          {isVotingOpen && (
            <span className="nav-badge" style={{ background: "#4caf50" }}>!</span>
          )}
        </button>
      </nav>
    </div>
  );
}

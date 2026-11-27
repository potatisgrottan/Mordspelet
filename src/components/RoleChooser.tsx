"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import GmPinModal from "./GmPinModal";
import type { RoleCatalogueItem, RoleId } from "@/lib/types";

interface Props {
  initialRoles: RoleCatalogueItem[];
  initialTakenRoles: RoleId[];
  isGated: boolean;
  mode?: "live" | "test";
}

export default function RoleChooser({
  initialRoles,
  initialTakenRoles,
  isGated,
  mode = "live",
}: Props) {
  const [roles, setRoles] = useState<RoleCatalogueItem[]>(initialRoles);
  const [takenRoles, setTakenRoles] = useState<RoleId[]>(initialTakenRoles);
  const [gated, setGated] = useState(isGated);
  const [gateCode, setGateCode] = useState("");
  const [gateError, setGateError] = useState("");
  const [gateBusy, setGateBusy] = useState(false);

  const [selectedRole, setSelectedRole] = useState<RoleCatalogueItem | null>(null);
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState("");

  const [gmModalOpen, setGmModalOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Poll taken roles status every 4 seconds to keep taken state live
  useEffect(() => {
    if (!gated) return;

    let mounted = true;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/game/${mode}/state`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (mounted && data.takenRoles) {
            setTakenRoles(data.takenRoles);
          }
        }
      } catch {}
    }, 4000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [gated, mode]);

  // Handle escape key on modal
  useEffect(() => {
    if (!selectedRole) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !claimBusy) {
        setSelectedRole(null);
        setClaimError("");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    dialogRef.current?.focus();
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedRole, claimBusy]);

  async function handleUnlockGate(e: React.FormEvent) {
    e.preventDefault();
    if (!gateCode.trim() || gateBusy) return;

    setGateBusy(true);
    setGateError("");

    try {
      const res = await fetch(`/api/game/${mode}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: gateCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Fel inträdeskod.");
      }

      // Fetch catalogue
      const catRes = await fetch(`/api/game/${mode}/catalogue`, { cache: "no-store" });
      if (catRes.ok) {
        const catData = await catRes.json();
        setRoles(catData);
      }
      setGated(true);
    } catch (err: unknown) {
      setGateError(err instanceof Error ? err.message : "Kunde inte låsa upp.");
    } finally {
      setGateBusy(false);
    }
  }

  async function handleClaimRole() {
    if (!selectedRole || claimBusy) return;

    setClaimBusy(true);
    setClaimError("");

    try {
      const res = await fetch(`/api/game/${mode}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId: selectedRole.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Kunde inte välja roll.");
      }

      // On successful lock, redirect to private role card
      window.location.replace(`/roll/${selectedRole.id}?mode=${mode}`);
    } catch (err: unknown) {
      setClaimError(err instanceof Error ? err.message : "Ett fel inträffade.");
      setClaimBusy(false);
      // Refresh taken roles in case another guest claimed it
      try {
        const stateRes = await fetch(`/api/game/${mode}/state`, { cache: "no-store" });
        if (stateRes.ok) {
          const stateData = await stateRes.json();
          if (stateData.takenRoles) setTakenRoles(stateData.takenRoles);
        }
      } catch {}
    }
  }

  return (
    <>
      {!gated ? (
        <section className="gate-card" aria-label="Lås upp festen">
          <p className="eyebrow">EN PRIVAT AFTON</p>
          <span className="ornament" aria-hidden="true">✦ ❦ ✦</span>
          <h2 style={{ fontSize: "1.4rem", margin: "8px 0 12px", color: "var(--gold-light)" }}>
            Välkommen till Bjällerholm
          </h2>
          <p>
            Slå in den gemensamma koden från värden för att se herrgårdens gäster och välja din karaktär.
          </p>
          <form onSubmit={handleUnlockGate}>
            <div className="gate-input-row">
              <input
                type="password"
                className="gate-input"
                placeholder="Kvällens festkod"
                value={gateCode}
                onChange={(e) => setGateCode(e.target.value)}
                autoComplete="off"
                disabled={gateBusy}
              />
              <button
                type="submit"
                className="button-primary"
                disabled={gateBusy || !gateCode.trim()}
              >
                {gateBusy ? "Öppnar…" : "Träd in"}
              </button>
            </div>
            {gateError && (
              <p role="alert" className="error-message" style={{ marginTop: "12px" }}>
                {gateError}
              </p>
            )}
          </form>
        </section>
      ) : (
        <section className="role-selection" aria-labelledby="choose-title">
          <div className="section-intro">
            <p className="eyebrow">VÄLJ DIN KARAKTÄR</p>
            <h2 id="choose-title">Herrgårdens gäster och sällskap</h2>
            <p>
              Tryck på ditt rollkort. Familjer delar ett gemensamt kort på en mobil. Bekräfta först när du är säker – valet förseglas permanent till denna telefon.
            </p>
          </div>

          <div className="role-grid">
            {roles.map((role) => {
              const isTaken = takenRoles.includes(role.id);
              return (
                <button
                  key={role.id}
                  className="role-tile"
                  onClick={() => {
                    setSelectedRole(role);
                    setClaimError("");
                  }}
                  disabled={isTaken}
                  aria-label={`Välj ${role.name}${isTaken ? " (Redan upptagen)" : ""}`}
                >
                  {isTaken && (
                    <span className="role-tile-taken-badge" aria-hidden="true">
                      Låst av gäst
                    </span>
                  )}

                  <div className="portrait-wrap">
                    {role.members.length > 1 ? (
                      <div className="portrait-wrap-multi">
                        {role.members.map((member) => (
                          <div key={member.id} className="portrait-slice">
                            <img
                              src={`/api/game/${mode}/assets/portrait/${member.id}`}
                              alt={`Porträtt av ${member.name}`}
                              loading="lazy"
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <img
                        src={`/api/game/${mode}/assets/portrait/${role.members[0]?.id}`}
                        alt={`Porträtt av ${role.name}`}
                        loading="lazy"
                      />
                    )}
                  </div>

                  <div className="role-tile-bottom">
                    <div>
                      <h3>{role.name}</h3>
                      <span>{role.title}</span>
                    </div>
                    {role.family && (
                      <div className="role-tile-candidate">
                        {role.members.map((m) => m.name).join(" & ")}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}

            {/* 14th card: Ture Julfrid (GM entry) */}
            <button
              className="role-tile gm-tile"
              onClick={() => setGmModalOpen(true)}
              aria-label="Ture Julfrid (Spelledare)"
            >
              <span className="gm-badge">Spelledare</span>
              <div className="portrait-wrap">
                <img
                  src={`/api/game/${mode}/assets/portrait/ture-julfrid`}
                  alt="Porträtt av Ture Julfrid"
                  loading="lazy"
                />
              </div>
              <div className="role-tile-bottom">
                <div>
                  <h3>Ture Julfrid</h3>
                  <span>Godsets värd & spelledare</span>
                </div>
                <div className="role-tile-candidate" style={{ color: "var(--gold)" }}>
                  Kräver PIN-kod ›
                </div>
              </div>
            </button>
          </div>
        </section>
      )}

      {/* Role Confirmation Dialog */}
      {selectedRole && (
        <div
          className="dialog-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !claimBusy) {
              setSelectedRole(null);
            }
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-role-title"
            tabIndex={-1}
            className="confirmation-dialog"
          >
            <p className="eyebrow">FÖRSEGLA ROLLVAL</p>
            <span className="ornament" aria-hidden="true">✦ ❦ ✦</span>
            <h2 id="confirm-role-title">
              Är du <em>{selectedRole.name}</em>?
            </h2>
            <p>
              {selectedRole.family
                ? `Detta rollkort delas av hela familjen (${selectedRole.members.map((m) => m.name).join(", ")}).`
                : selectedRole.title}
            </p>
            <p style={{ fontStyle: "italic", color: "var(--gold-light)", margin: "14px 0" }}>
              När du trycker på knappen låses denna webbläsare till din roll. Du kan inte gå tillbaka för att välja någon annan. Endast spelledaren kan återställa ett rollval.
            </p>

            {claimError && (
              <p role="alert" className="error-message" style={{ margin: "12px 0" }}>
                {claimError}
              </p>
            )}

            <div className="dialog-actions">
              <button
                type="button"
                className="button-quiet"
                onClick={() => setSelectedRole(null)}
                disabled={claimBusy}
              >
                Avbryt
              </button>
              <button
                type="button"
                className="button-primary"
                onClick={handleClaimRole}
                disabled={claimBusy}
              >
                {claimBusy ? "Förseglar…" : "Ja, lås min roll"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GM PIN Modal */}
      <GmPinModal
        isOpen={gmModalOpen}
        onClose={() => setGmModalOpen(false)}
        mode={mode}
      />
    </>
  );
}

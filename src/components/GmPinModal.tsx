"use client";

import { useState } from "react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  mode?: "live" | "test";
}

export default function GmPinModal({ isOpen, onClose, mode = "live" }: Props) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!pin.trim() || busy) return;

    setBusy(true);
    setError("");

    try {
      const res = await fetch(`/api/game/${mode}/gm/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Fel spelledarkod.");
      }
      window.location.href = `/spelledare?mode=${mode}`;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Inloggningen misslyckades.");
      setBusy(false);
    }
  }

  return (
    <div
      className="dialog-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="confirmation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gm-title"
      >
        <p className="eyebrow">SPELLEDARE & VÄRD</p>
        <span className="ornament" aria-hidden="true">✦ ♜ ✦</span>
        <h2 id="gm-title">Ture Julfrids kontrollpanel</h2>
        <p>
          Endast för kvällens spelledare. Ange spelledarkoden <strong>1143</strong> för att öppna kontrollpanelen ({mode.toUpperCase()}-läge).
        </p>

        <form onSubmit={handleLogin}>
          <div style={{ margin: "20px 0" }}>
            <input
              type="password"
              autoFocus
              className="gate-input"
              style={{ width: "100%", textAlign: "center", fontSize: "1.4rem", letterSpacing: "0.25em" }}
              placeholder="1143"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              disabled={busy}
            />
          </div>

          {error && (
            <p role="alert" className="error-message" style={{ marginBottom: "16px" }}>
              {error}
            </p>
          )}

          <div className="dialog-actions">
            <button
              type="button"
              className="button-quiet"
              onClick={onClose}
              disabled={busy}
            >
              Avbryt
            </button>
            <button
              type="submit"
              className="button-primary"
              disabled={busy || !pin.trim()}
            >
              {busy ? "Verifierar…" : "Öppna kontrollpanelen"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from "react";
import { Globe, KeyRound, ShieldCheck, X } from "lucide-react";

interface PasskeyCandidate {
  id: string;
  name: string;
  username: string;
  credentialId: string;
}

interface PasskeyApprovalDetails {
  requestId: string;
  mode: "create" | "get";
  verifiedRpId: string;
  verifiedOrigin: string;
  username?: string;
  candidates: PasskeyCandidate[];
}

interface PasskeyApprovalScreenProps {
  requestId: string;
}

export function PasskeyApprovalScreen({ requestId }: PasskeyApprovalScreenProps) {
  const [details, setDetails] = useState<PasskeyApprovalDetails | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [faviconError, setFaviconError] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-mode", "popout");
    chrome.runtime.sendMessage({ type: "GET_PASSKEY_APPROVAL", requestId }, (res) => {
      setLoading(false);
      if (chrome.runtime.lastError || !res?.request) {
        setError(res?.error || chrome.runtime.lastError?.message || "Passkey request is no longer active.");
        return;
      }
      const req: PasskeyApprovalDetails = res.request;
      setDetails(req);
      if (req.candidates.length > 0) {
        setSelectedItemId(req.candidates[0].id);
      }
    });
  }, [requestId]);

  const submitDecision = (decision: "approve" | "use_browser" | "cancel") => {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    chrome.runtime.sendMessage(
      {
        type: "RESOLVE_PASSKEY_APPROVAL",
        requestId,
        decision,
        selectedItemId: selectedItemId || undefined,
      },
      (res) => {
        if (chrome.runtime.lastError) {
          setSubmitting(false);
          setError(chrome.runtime.lastError.message || "Failed to submit decision.");
          return;
        }
        if (res?.error && decision === "approve") {
          setSubmitting(false);
          setError(res.error);
          return;
        }
        window.close();
      }
    );
  };

  if (loading) {
    return (
      <div className="screen" style={{ justifyContent: "center", alignItems: "center", gap: 10 }}>
        <span className="spinner" style={{ width: 22, height: 22 }} />
        <div style={{ fontSize: 12, color: "var(--neutral-400)" }}>Verifying passkey request…</div>
      </div>
    );
  }

  if (!details) {
    return (
      <div className="screen" style={{ justifyContent: "center", alignItems: "center", padding: 24, textAlign: "center", gap: 12 }}>
        <ShieldCheck size={28} style={{ color: "var(--neutral-400)" }} />
        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--neutral-100)" }}>Passkey Request Expired</div>
        <div style={{ fontSize: 12, color: "var(--neutral-400)", lineHeight: 1.4 }}>{error}</div>
        <button type="button" className="btn btn-primary" style={{ marginTop: 8, width: "100%", height: 38 }} onClick={() => window.close()}>
          Close
        </button>
      </div>
    );
  }

  const isCreate = details.mode === "create";
  const selectedCandidate = details.candidates.find((c) => c.id === selectedItemId) || details.candidates[0];
  const primaryAccountText = isCreate
    ? details.username || "New Passkey"
    : selectedCandidate?.username || selectedCandidate?.name || "Saved Passkey";

  return (
    <div
      className="screen"
      style={{
        padding: 18,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "var(--bg)",
      }}
    >
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <img
              src="icons/vaultr-lock-dark-transparent-32.png"
              alt="VaultR"
              style={{ width: 20, height: 20, borderRadius: 5 }}
            />
            <span style={{ fontSize: 13, fontWeight: 700, color: "var(--neutral-100)" }}>VaultR</span>
            <span
              style={{
                fontSize: 9.5,
                fontWeight: 700,
                color: "#38bdf8",
                background: "rgba(56, 189, 248, 0.12)",
                border: "1px solid rgba(56, 189, 248, 0.28)",
                padding: "2px 6px",
                borderRadius: 5,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Passkey
            </span>
          </div>
          <button
            type="button"
            className="detail-action-btn"
            title="Cancel"
            aria-label="Cancel passkey request"
            onClick={() => submitDecision("cancel")}
            disabled={submitting}
          >
            <X size={15} />
          </button>
        </div>

        <div style={{ fontSize: 16, fontWeight: 600, color: "var(--neutral-100)", marginBottom: 6 }}>
          {isCreate ? "Save Passkey to VaultR?" : "Sign In with Passkey"}
        </div>
        <div style={{ fontSize: 12, color: "var(--neutral-400)", marginBottom: 16, lineHeight: 1.4 }}>
          {isCreate
            ? "Confirm saving an encrypted passkey bound to this verified origin."
            : "Approve signing this challenge with your VaultR passkey."}
        </div>

        <div
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: 12,
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginBottom: 12,
          }}
        >
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 9,
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            {!faviconError && details.verifiedRpId ? (
              <img
                src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(details.verifiedRpId)}&sz=64`}
                alt=""
                style={{ width: 20, height: 20, borderRadius: 4 }}
                onError={() => setFaviconError(true)}
              />
            ) : (
              <Globe size={17} style={{ color: "var(--neutral-400)" }} />
            )}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--neutral-100)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {details.verifiedRpId}
            </div>
            <div style={{ fontSize: 11, color: "var(--neutral-500)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: 1 }}>
              Origin: {details.verifiedOrigin}
            </div>
            <div style={{ fontSize: 12, color: "var(--neutral-300)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: 3 }}>
              {primaryAccountText}
            </div>
          </div>
        </div>

        {!isCreate && details.candidates.length > 1 && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: "var(--neutral-400)", marginBottom: 6 }}>
              Choose saved passkey
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 115, overflowY: "auto" }}>
              {details.candidates.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => setSelectedItemId(cand.id)}
                  style={{
                    textAlign: "left",
                    padding: "8px 10px",
                    borderRadius: 9,
                    border: cand.id === selectedItemId ? "1px solid #38bdf8" : "1px solid var(--border)",
                    background: cand.id === selectedItemId ? "rgba(56, 189, 248, 0.1)" : "var(--surface)",
                    color: "var(--neutral-100)",
                    cursor: "pointer",
                    fontSize: 12,
                    fontWeight: 500,
                  }}
                >
                  {cand.username || cand.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--neutral-500)" }}>
          <ShieldCheck size={13} style={{ color: "#22c55e", flexShrink: 0 }} />
          <span>Verified extension prompt — inaccessible to page scripts</span>
        </div>

        {error && (
          <div style={{ marginTop: 10, fontSize: 11.5, color: "#f87171", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", padding: "8px 10px", borderRadius: 8 }}>
            {error}
          </div>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
        <button
          type="button"
          className="btn btn-primary"
          disabled={submitting}
          style={{ width: "100%", height: 40, borderRadius: 10, justifyContent: "center", gap: 6, fontSize: 13, fontWeight: 600 }}
          onClick={() => submitDecision("approve")}
        >
          <KeyRound size={14} />
          <span>{submitting ? "Signing…" : isCreate ? "Save Passkey" : "Sign In"}</span>
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={submitting}
            style={{ flex: 1, height: 36, borderRadius: 9, justifyContent: "center", fontSize: 12 }}
            onClick={() => submitDecision("use_browser")}
          >
            Use Browser
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={submitting}
            style={{ flex: 1, height: 36, borderRadius: 9, justifyContent: "center", fontSize: 12 }}
            onClick={() => submitDecision("cancel")}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

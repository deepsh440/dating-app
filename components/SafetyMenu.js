"use client";

import { useState } from "react";
import { supabase } from "../lib/supabase";

const REASONS = [
  { value: "harassment", label: "Harassment or abusive messages" },
  { value: "scam_or_fake", label: "Scam or fake profile" },
  { value: "inappropriate_photos", label: "Inappropriate photos" },
  { value: "made_me_uncomfortable", label: "Made me uncomfortable" },
  { value: "other", label: "Something else" },
];

export default function SafetyMenu({ otherId, otherName, myId, onDone }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState("menu");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function close() {
    setOpen(false);
    setStep("menu");
    setReason("");
    setError("");
  }

  async function submit() {
    if (!reason) {
      setError("Choose a reason first.");
      return;
    }
    setSaving(true);
    setError("");

    const { error: blockError } = await supabase
      .from("blocks")
      .insert({ blocker_id: myId, blocked_id: otherId, reason });

    if (blockError) {
      setSaving(false);
      setError(blockError.message);
      return;
    }

    const label = REASONS.find((r) => r.value === reason)?.label || reason;
    const { error: reportError } = await supabase
      .from("reports")
      .insert({ reporter_id: myId, reported_id: otherId, reason: label });

    setSaving(false);
    if (reportError && reportError.code !== "23505") {
      setError(reportError.message);
      return;
    }

    close();
    onDone?.();
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Safety options"
        className="btn btn-ghost btn-sm"
      >
        ⋯
      </button>

      {open && (
        <div className="card fade-in absolute right-0 top-10 z-10 flex w-72 flex-col gap-3 p-4 text-left">
          {step === "menu" && (
            <>
              <p className="text-sm font-semibold">Safety for {otherName}</p>
              <button
                type="button"
                onClick={() => setStep("confirm")}
                className="btn btn-ghost btn-sm w-full"
                style={{ color: "var(--brand-dark)" }}
              >
                Block and report
              </button>
              <button type="button" onClick={close} className="btn btn-ghost btn-sm w-full">
                Cancel
              </button>
            </>
          )}

          {step === "confirm" && (
            <>
              <p className="text-sm">
                Blocking removes {otherName} from your matches and chats, and they won't be able to see or message you. You'll choose a reason next.
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={close} className="btn btn-ghost btn-sm flex-1">
                  Cancel
                </button>
                <button type="button" onClick={() => setStep("reason")} className="btn btn-primary btn-sm flex-1">
                  Continue
                </button>
              </div>
            </>
          )}

          {step === "reason" && (
            <>
              <p className="text-sm font-semibold">Why are you blocking {otherName}?</p>
              <select className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="">Choose a reason</option>
                {REASONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
              {error && <p className="text-sm text-rose-600">{error}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={close} className="btn btn-ghost btn-sm flex-1">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submit}
                  disabled={!reason || saving}
                  className="btn btn-primary btn-sm flex-1"
                >
                  {saving ? "Blocking..." : "Block"}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

const REASONS = [
  "I found someone on the app",
  "I'm taking a break from dating",
  "The matches aren't what I'm looking for",
  "I'm worried about my privacy",
  "Something else",
];

const CONSEQUENCES = [
  "Your profile, photos and prompts are removed from Browse and from everyone's matches.",
  "Your likes, matches, messages and contact requests are deleted permanently.",
  "This can't be undone. To come back, you'd need to sign up again and verify.",
];

const CONFIRM_TEXT = "delete my profile";

export default function DeleteAccountFlow({ onPaused }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [reason, setReason] = useState("");
  const [ticks, setTicks] = useState([false, false, false]);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const allTicked = ticks.every(Boolean);
  const confirmed = typed.trim().toLowerCase() === CONFIRM_TEXT;

  function reset() {
    setStep(1);
    setReason("");
    setTicks([false, false, false]);
    setTyped("");
    setError("");
  }

  function openFlow() {
    reset();
    setNotice("");
    setOpen(true);
  }

  function closeFlow() {
    setOpen(false);
    reset();
  }

  function toggleTick(i) {
    setTicks((prev) => prev.map((v, idx) => (idx === i ? !v : v)));
  }

  async function pauseInstead() {
    setBusy(true);
    setError("");

    const { data: userData } = await supabase.auth.getUser();
    const { error: pauseError } = await supabase
      .from("profiles")
      .update({ paused: true })
      .eq("id", userData.user.id);

    setBusy(false);

    if (pauseError) {
      setError(pauseError.message);
      return;
    }
    onPaused?.();
    closeFlow();
    setNotice("Your profile is paused. It's hidden from Browse and from others' matches until you turn it back on.");
  }

  async function deleteAccount() {
    if (!confirmed) return;
    setBusy(true);
    setError("");

    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user.id;

    const { data: files } = await supabase.storage
      .from("profile-photos")
      .list(uid, { limit: 100 });

    if (files && files.length > 0) {
      await supabase.storage
        .from("profile-photos")
        .remove(files.map((f) => `${uid}/${f.name}`));
    }

    const { error: deleteError } = await supabase.rpc("delete_my_account");

    if (deleteError) {
      setBusy(false);
      setError(deleteError.message);
      return;
    }

    await supabase.auth.signOut();
    router.push("/");
  }

  if (!open) {
    return (
      <div className="card flex flex-col gap-3 border-2 border-rose-100">
        <p className="text-sm font-bold text-rose-600">Delete my account</p>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          You can delete your account in three steps. You can also pause your profile instead, which keeps your data.
        </p>
        <button type="button" onClick={openFlow} className="btn btn-danger">
          Delete my account
        </button>
        {notice && <p className="text-sm" style={{ color: "var(--ink)" }}>{notice}</p>}
      </div>
    );
  }

  return (
    <div className="card fade-in flex flex-col gap-4 border-2 border-rose-100">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-rose-600">Delete my account</p>
        <p className="text-xs" style={{ color: "var(--muted)" }}>Step {step} of 3</p>
      </div>

      {step === 1 && (
        <>
          <p className="text-lg font-bold" style={{ color: "var(--ink)" }}>Before you go</p>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Why are you leaving? This helps us improve the app.
          </p>
          <div className="flex flex-col gap-2">
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className="rounded-2xl border-2 px-4 py-2 text-left text-sm font-semibold"
                style={{
                  borderColor: reason === r ? "var(--brand)" : "#f0d6e0",
                  background: reason === r ? "#fff0f3" : "#fff",
                  color: "var(--ink)",
                }}
              >
                {r}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={closeFlow} className="btn btn-ghost btn-sm flex-1">
              Cancel
            </button>
            <button type="button" onClick={pauseInstead} disabled={busy} className="btn btn-ghost btn-sm flex-1">
              {busy ? "Pausing..." : "Pause instead"}
            </button>
            <button type="button" onClick={() => setStep(2)} disabled={!reason} className="btn btn-primary btn-sm flex-1">
              Continue
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <p className="text-lg font-bold" style={{ color: "var(--ink)" }}>What you'll lose</p>
          {CONSEQUENCES.map((c, i) => (
            <label key={c} className="flex items-start gap-3 text-left text-sm" style={{ color: "var(--ink)" }}>
              <input
                type="checkbox"
                checked={ticks[i]}
                onChange={() => toggleTick(i)}
                className="mt-1 h-4 w-4 shrink-0"
              />
              <span>{c}</span>
            </label>
          ))}
          <div className="flex gap-2">
            <button type="button" onClick={() => setStep(1)} className="btn btn-ghost btn-sm flex-1">
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              disabled={!allTicked}
              className="btn btn-primary btn-sm flex-1"
            >
              Continue
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <p className="text-lg font-bold" style={{ color: "var(--ink)" }}>Type to confirm</p>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Type <span className="font-bold">{CONFIRM_TEXT}</span> below to confirm.
          </p>
          <input
            className="field"
            placeholder={CONFIRM_TEXT}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setStep(2)} className="btn btn-ghost btn-sm flex-1">
              Back
            </button>
            <button
              type="button"
              onClick={deleteAccount}
              disabled={!confirmed || busy}
              className="btn btn-danger btn-sm flex-1"
            >
              {busy ? "Deleting..." : "Delete my account"}
            </button>
          </div>
        </>
      )}

      {step !== 3 && error && <p className="text-sm text-rose-600">{error}</p>}
    </div>
  );
}
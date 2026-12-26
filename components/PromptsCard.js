"use client";

import { useState } from "react";
import { supabase } from "../lib/supabase";
import { PROMPTS } from "../lib/prompts";

const SLOTS = 3;
const MAX_ANSWER = 150;

function startSlots(saved) {
  const list = Array.isArray(saved) ? saved : [];
  return Array.from({ length: SLOTS }, (_, i) => ({
    prompt: list[i]?.prompt || "",
    answer: list[i]?.answer || "",
  }));
}

export default function PromptsCard({ userId, prompts, onSaved }) {
  const saved = Array.isArray(prompts)
    ? prompts.filter((p) => p && p.prompt && p.answer)
    : [];
  const [editing, setEditing] = useState(false);
  const [slots, setSlots] = useState(() => startSlots(prompts));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  function startEditing() {
    setSlots(startSlots(prompts));
    setMessage("");
    setEditing(true);
  }

  function updateSlot(i, field, value) {
    setSlots((prev) =>
      prev.map((s, idx) => (idx === i ? { ...s, [field]: value } : s))
    );
  }

  async function save() {
    const partial = slots.some(
      (s) => (s.prompt && !s.answer.trim()) || (!s.prompt && s.answer.trim())
    );
    if (partial) {
      setMessage("Each prompt needs both a question and an answer, or leave it empty.");
      return;
    }

    const cleaned = slots
      .map((s) => ({ prompt: s.prompt, answer: s.answer.trim() }))
      .filter((s) => s.prompt && s.answer);

    setBusy(true);
    setMessage("");

    const { error } = await supabase
      .from("profiles")
      .update({ prompts: cleaned })
      .eq("id", userId);

    setBusy(false);

    if (error) {
      setMessage("Error: " + error.message);
      return;
    }
    setEditing(false);
    onSaved?.(cleaned);
  }

  if (!editing) {
    return (
      <div className="card flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold">Prompts</p>
          <button type="button" onClick={startEditing} className="btn btn-ghost btn-sm">
            {saved.length ? "Edit" : "Add prompts"}
          </button>
        </div>

        {saved.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Answer three prompts so people have something to start a conversation with.
          </p>
        ) : (
          saved.map((p, i) => (
            <div key={i} className="rounded-2xl bg-pink-50 p-3">
              <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                {p.prompt}
              </p>
              <p className="mt-1 font-semibold" style={{ color: "var(--ink)" }}>
                {p.answer}
              </p>
            </div>
          ))
        )}

        {message && <p className="text-sm text-rose-600">{message}</p>}
      </div>
    );
  }

  return (
    <div className="card flex flex-col gap-4">
      <p className="text-sm font-bold">Your prompts</p>

      {slots.map((s, i) => {
        const taken = slots
          .filter((x, idx) => idx !== i && x.prompt)
          .map((x) => x.prompt);
        const options = PROMPTS.filter((p) => !taken.includes(p));
        return (
          <div key={i} className="flex flex-col gap-2">
            <select
              className="field"
              value={s.prompt}
              onChange={(e) => updateSlot(i, "prompt", e.target.value)}
            >
              <option value="">Choose a prompt</option>
              {options.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <textarea
              className="field"
              rows={2}
              maxLength={MAX_ANSWER}
              placeholder="Your answer"
              value={s.answer}
              onChange={(e) => updateSlot(i, "answer", e.target.value)}
            />
          </div>
        );
      })}

      <p className="text-xs" style={{ color: "var(--muted)" }}>
        Leave a prompt empty if you don't want to answer it. Up to {MAX_ANSWER} characters each.
      </p>

      <div className="flex gap-2">
        <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost btn-sm flex-1">
          Cancel
        </button>
        <button type="button" onClick={save} disabled={busy} className="btn btn-primary btn-sm flex-1">
          {busy ? "Saving..." : "Save prompts"}
        </button>
      </div>

      {message && <p className="text-sm text-rose-600">{message}</p>}
    </div>
  );
}
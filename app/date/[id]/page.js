"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "../../../lib/supabase";

const INTENTS = [
  { value: "serious", label: "Serious" },
  { value: "casual", label: "Casual" },
  { value: "friendship", label: "Friendship" },
];

const KIND_LABEL = {
  cafe: "Cafe",
  park: "Park",
  bookstore: "Bookstore",
  "live music venue": "Live music venue",
  "bowling alley": "Bowling alley",
  museum: "Museum",
  "art gallery": "Art gallery",
  "board game cafe": "Board game cafe",
  "dessert shop": "Dessert shop",
  "rooftop restaurant": "Rooftop restaurant",
  "lakeside walk": "Lakeside walk",
  "food court": "Food court",
  cinema: "Cinema",
  "sports bar": "Sports bar",
};

function firstName(name) {
  return (name || "").trim().split(/\s+/)[0] || "your match";
}

// datetime-local needs "YYYY-MM-DDTHH:mm" in local time.
function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function IdeaCard({ idea, picked, onPick, disabled }) {
  return (
    <div
      className="flex flex-col gap-2 rounded-2xl border-2 p-4"
      style={{ borderColor: picked ? "var(--brand)" : "#f0d6e0" }}
    >
      <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
        {KIND_LABEL[idea.kind] || "Public place"}
      </p>
      <p className="font-bold" style={{ color: "var(--ink)" }}>{idea.title}</p>
      <p className="text-sm" style={{ color: "var(--ink)" }}>{idea.reason}</p>
      <div className="flex flex-wrap gap-2">
        <a href={idea.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
          Find on Maps
        </a>
        <button
          type="button"
          onClick={onPick}
          disabled={disabled}
          className={picked ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"}
        >
          {picked ? "Your pick" : "Pick this"}
        </button>
      </div>
    </div>
  );
}

export default function DatePage() {
  const params = useParams();
  const otherId = params.id;

  const [status, setStatus] = useState("loading");
  const [other, setOther] = useState(null);
  const [meet, setMeet] = useState(null);
  const [plan, setPlan] = useState(null);
  const [planTime, setPlanTime] = useState("");
  const [planArea, setPlanArea] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const detailsLoaded = useRef(false);

  useEffect(() => {
    init();
  }, [otherId]);

  useEffect(() => {
    if (status !== "ready") return;
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [status]);

  async function init() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("noUser");
      return;
    }
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, name")
      .eq("id", otherId)
      .maybeSingle();
    if (!profile) {
      setStatus("notMatched");
      return;
    }
    setOther(profile);
    await load();
  }

  async function load() {
    const { data: m, error } = await supabase.rpc("meet_state", { other: otherId });
    if (error) {
      setStatus((s) => (s === "loading" ? "notMatched" : s));
      setMessage(error.message);
      return;
    }
    setMeet(m);
    setStatus("ready");

    const { data: p } = await supabase.rpc("date_plan_state", { other: otherId });
    if (p) {
      setPlan(p);
      if (p.planTime && !detailsLoaded.current) {
        detailsLoaded.current = true;
        setPlanTime(toLocalInput(p.planTime));
        setPlanArea(p.planArea || "");
      }
    }
  }

  async function toggleMeet() {
    setBusy(true);
    setMessage("");
    const { error } = await supabase.rpc("save_meet_choice", {
      other: otherId,
      meet_flag: !meet.myMeet,
      intent_value: null,
    });
    setBusy(false);
    if (error) setMessage(error.message);
    await load();
  }

  async function chooseIntent(value) {
    setBusy(true);
    setMessage("");
    const { error } = await supabase.rpc("save_meet_choice", {
      other: otherId,
      meet_flag: null,
      intent_value: value,
    });
    setBusy(false);
    if (error) setMessage(error.message);
    await load();
  }

  async function getIdeas() {
    setBusy(true);
    setMessage("");
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;

    const res = await fetch("/api/date-ideas", {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ otherId }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);

    if (!res.ok) {
      setMessage(body.error || "Could not get ideas. Please try again.");
      return;
    }
    await load();
  }

  async function pick(idx) {
    setBusy(true);
    setMessage("");
    const { error } = await supabase.rpc("pick_date_idea", { other: otherId, idx });
    setBusy(false);
    if (error) setMessage(error.message);
    await load();
  }

  async function saveDetails() {
    if (!planTime) {
      setMessage("Choose a date and time first.");
      return;
    }
    setBusy(true);
    setMessage("");
    const { error } = await supabase.rpc("set_date_details", {
      other: otherId,
      when_at: new Date(planTime).toISOString(),
      area: planArea,
    });
    setBusy(false);
    if (error) setMessage(error.message);
    await load();
  }

  const agreedIdea =
    plan?.status === "agreed" && plan.ideas ? plan.ideas[plan.agreedIdx] : null;

  function planText() {
    const when = plan.planTime
      ? new Date(plan.planTime).toLocaleString([], {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "time to be decided";
    const where = plan.planArea || KIND_LABEL[agreedIdea.kind] || "area to be decided";
    return `I'm going on a date with ${firstName(other.name)}. When: ${when}. Where: ${where}. Plan: ${agreedIdea.title}. Shared from Dating App.`;
  }

  // Phone share sheet when available, otherwise WhatsApp.
  async function sharePlan() {
    const text = planText();
    if (navigator.share) {
      try {
        await navigator.share({ title: "My date plan", text });
      } catch {
        // Cancelled by the user. Nothing to do.
      }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  function sendWhatsApp() {
    window.open(`https://wa.me/?text=${encodeURIComponent(planText())}`, "_blank", "noopener");
  }

  if (status === "loading") {
    return <main className="p-8 text-center">Loading...</main>;
  }

  if (status === "noUser") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>Log in to plan a date.</p>
        <Link href="/login" className="btn btn-primary">Log in</Link>
      </main>
    );
  }

  if (status === "notMatched") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>You can only plan dates with people you've matched with.</p>
        <Link href="/matches" className="btn btn-primary">Back to matches</Link>
      </main>
    );
  }

  return (
    <main className="fade-in mx-auto flex w-full max-w-xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between gap-3">
        <Link href="/matches" className="btn btn-ghost btn-sm">Back to matches</Link>
        <p className="truncate text-sm font-semibold" style={{ color: "var(--muted)" }}>
          {other.name}
        </p>
      </div>

      <h1 className="section-title">Meet and plan</h1>

      {message && (
        <p className="rounded-full bg-white px-4 py-2 text-center text-sm font-semibold text-rose-600 shadow">
          {message}
        </p>
      )}

      <section className="card flex flex-col gap-4">
        <div>
          <p className="text-lg font-bold" style={{ color: "var(--ink)" }}>Would you like to meet?</p>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Tap privately. {firstName(other.name)} sees nothing until you both tap.
          </p>
        </div>

        <button
          type="button"
          onClick={toggleMeet}
          disabled={busy}
          className={meet.myMeet ? "btn btn-primary" : "btn btn-ghost"}
        >
          {meet.myMeet ? "Interest sent. Tap to withdraw" : "I'd like to meet"}
        </button>

        {meet.meetRevealed ? (
          <p className="rounded-2xl bg-pink-50 p-3 text-center font-semibold" style={{ color: "var(--ink)" }}>
            You both want to meet.
          </p>
        ) : meet.myMeet ? (
          <p className="text-center text-sm" style={{ color: "var(--muted)" }}>
            Waiting. You'll both see it together once it's mutual.
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <p className="text-sm font-bold" style={{ color: "var(--ink)" }}>
            What are you looking for from this?
          </p>
          <div className="flex flex-wrap gap-2">
            {INTENTS.map((i) => {
              const selected = meet.myIntent === i.value;
              return (
                <button
                  key={i.value}
                  type="button"
                  disabled={busy}
                  onClick={() => chooseIntent(i.value)}
                  className="rounded-full border-2 px-4 py-2 text-sm font-semibold transition hover:scale-105"
                  style={{
                    borderColor: selected ? "var(--brand)" : "#f0d6e0",
                    background: selected ? "linear-gradient(90deg, var(--brand), #ff758f)" : "#fff",
                    color: selected ? "#fff" : "var(--ink)",
                  }}
                >
                  {i.label}
                </button>
              );
            })}
          </div>

          {meet.intentRevealed ? (
            <p className="text-sm" style={{ color: "var(--ink)" }}>
              You chose {INTENTS.find((i) => i.value === meet.myIntent)?.label}.{" "}
              {firstName(other.name)} chose {INTENTS.find((i) => i.value === meet.theirIntent)?.label}.
            </p>
          ) : meet.myIntent ? (
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Your answer stays private until {firstName(other.name)} answers too.
            </p>
          ) : null}
        </div>
      </section>

      {meet.meetRevealed && (
        <section className="card flex flex-col gap-4">
          <div>
            <p className="text-lg font-bold" style={{ color: "var(--ink)" }}>Plan a date</p>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Three ideas from your shared interests. Each of you picks one. When your picks match, that's your plan.
            </p>
          </div>

          {(!plan || plan.status === "none") && (
            <button type="button" onClick={getIdeas} disabled={busy} className="btn btn-primary">
              {busy ? "Thinking..." : "Get three date ideas"}
            </button>
          )}

          {plan?.ideas && plan.status !== "agreed" && (
            <>
              {plan.status === "waiting" && (
                <p className="text-sm" style={{ color: "var(--muted)" }}>
                  Your pick is in. Waiting for theirs.
                </p>
              )}
              {plan.status === "pick_again" && (
                <p className="text-sm font-semibold text-rose-600">
                  Your picks didn't match. Choose again.
                </p>
              )}
              {plan.ideas.map((idea, i) => (
                <IdeaCard
                  key={i}
                  idea={idea}
                  picked={plan.myPick === i}
                  onPick={() => pick(i)}
                  disabled={busy}
                />
              ))}
            </>
          )}

          {agreedIdea && (
            <div className="flex flex-col gap-3">
              <p className="rounded-2xl bg-pink-50 p-3 text-center font-bold" style={{ color: "var(--ink)" }}>
                Plan agreed: {agreedIdea.title}
              </p>
              <a
                href={agreedIdea.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost btn-sm"
              >
                Find on Maps
              </a>

              <label className="text-sm font-bold" style={{ color: "var(--ink)" }}>When</label>
              <input
                type="datetime-local"
                className="field"
                value={planTime}
                onChange={(e) => setPlanTime(e.target.value)}
              />

              <label className="text-sm font-bold" style={{ color: "var(--ink)" }}>
                Where (area or landmark)
              </label>
              <input
                className="field"
                maxLength={120}
                placeholder="e.g. near the lake"
                value={planArea}
                onChange={(e) => setPlanArea(e.target.value)}
              />

              <button type="button" onClick={saveDetails} disabled={busy} className="btn btn-ghost">
                Save time and place
              </button>
              <button type="button" onClick={sharePlan} className="btn btn-primary">
                Share my plan
              </button>
              <button type="button" onClick={sendWhatsApp} className="btn btn-ghost">
                Send on WhatsApp
              </button>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Only {firstName(other.name)}'s first name, the time, the area and the plan are shared.
              </p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
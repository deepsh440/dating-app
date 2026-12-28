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
  dinner: "Dinner",
  lunch: "Lunch",
  cafe: "Cafe",
  movie: "Movie",
  park: "Park",
  walk: "Walk",
  dessert: "Dessert",
  "board games": "Board games",
  "live music": "Live music",
  bowling: "Bowling",
  museum: "Museum",
  "art gallery": "Art gallery",
  bookstore: "Bookstore",
  "sports match": "Sports match",
  "food court": "Food court",
};

function firstName(name) {
  return (name || "").trim().split(/\s+/)[0] || "your match";
}

function intentLabel(value) {
  return INTENTS.find((i) => i.value === value)?.label || "";
}

function isLink(v) {
  return /^https?:\/\//i.test(v || "");
}

// datetime-local needs "YYYY-MM-DDTHH:mm" in local time.
function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function PlaceLine({ label, value }) {
  if (!value) return null;
  return (
    <p className="text-sm" style={{ color: "var(--ink)" }}>
      <span className="font-semibold">{label}: </span>
      {isLink(value) ? (
        <a href={value} target="_blank" rel="noopener noreferrer" className="underline">
          Open in Maps
        </a>
      ) : (
        value
      )}
    </p>
  );
}

function IdeaCard({ idea, picked, placeValue, onPlaceChange, onPick, disabled }) {
  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border-2 p-4"
      style={{ borderColor: picked ? "var(--brand)" : "#f0d6e0" }}
    >
      <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
        {KIND_LABEL[idea.kind] || "Outing"}
      </p>
      <p className="font-bold" style={{ color: "var(--ink)" }}>{idea.title}</p>
      <p className="text-sm" style={{ color: "var(--ink)" }}>{idea.reason}</p>

      <a
        href={idea.mapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-ghost btn-sm w-full"
      >
        Open Maps to find a place
      </a>
      <p className="text-xs" style={{ color: "var(--muted)" }}>
        In Maps, open a place, tap Share, then Copy link. Come back here and paste it below, or type the place name.
      </p>

      <input
        className="field"
        maxLength={300}
        placeholder="Paste the Maps link or type the place name"
        value={placeValue}
        onChange={(e) => onPlaceChange(e.target.value)}
      />

      <button
        type="button"
        onClick={onPick}
        disabled={disabled}
        className={picked ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"}
      >
        {picked ? "Your pick" : "Pick this"}
      </button>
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
  const [pendingMeet, setPendingMeet] = useState(false);
  const [pendingIntent, setPendingIntent] = useState(null);
  const [placeDrafts, setPlaceDrafts] = useState({});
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

  // Sent means: you chose "I'd like to meet" and an answer, and pressed Sent.
  const sent = !!(meet && meet.myMeet && meet.myIntent);
  const meetOn = sent || pendingMeet;
  const intentOn = sent ? meet?.myIntent : pendingIntent;

  function toggleMeet() {
    if (sent) return;
    setPendingMeet((on) => {
      if (on) setPendingIntent(null);
      return !on;
    });
  }

  function chooseIntent(value) {
    if (sent || !meetOn) return;
    setPendingIntent(value);
  }

  async function sendInterest() {
    if (!pendingMeet || !pendingIntent) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.rpc("save_meet_choice", {
      other: otherId,
      meet_flag: true,
      intent_value: pendingIntent,
    });
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    setPendingMeet(false);
    setPendingIntent(null);
    await load();
  }

  async function declineRequest() {
    setBusy(true);
    setMessage("");
    const { error } = await supabase.rpc("decline_meet_request", { other: otherId });
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    setPendingMeet(false);
    setPendingIntent(null);
    await load();
  }

  async function getIdeas() {
    setBusy(true);
    setMessage("");

    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token || "";

    let res;
    let body = {};
    try {
      res = await fetch("/api/date-ideas", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ otherId }),
      });
      body = await res.json().catch(() => ({}));
    } catch (err) {
      setBusy(false);
      setMessage("Could not reach the server: " + err.message);
      return;
    }

    setBusy(false);

    if (!res.ok) {
      setMessage(body.error || `The server returned an error (${res.status}).`);
      return;
    }
    await load();
  }

  // The place is what you pasted from Maps, or a typed name. It's required before you pick.
  async function pick(idx) {
    const typed = placeDrafts[idx];
    const saved = plan?.myPick === idx ? plan.myPlace : "";
    const place = ((typed !== undefined ? typed : saved) || "").trim();

    if (!place) {
      setMessage("Paste the place from Maps, or type its name, then tap Pick this.");
      return;
    }

    setBusy(true);
    setMessage("");
    const { error } = await supabase.rpc("pick_date_idea", {
      other: otherId,
      idx,
      place_text: place,
    });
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

  const agreed = plan?.status === "agreed";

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
    const where = plan.planArea || plan.myPlace || plan.theirPlace || "to be decided";
    return `I'm going on a date with ${firstName(other.name)}. When: ${when}. Where: ${where}. Shared from Dating App.`;
  }

  async function sharePlan() {
    const text = planText();
    if (navigator.share) {
      try {
        await navigator.share({ title: "My date plan", text });
      } catch {
        // Cancelled by the user.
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

  if (!meet) {
    return <main className="p-8 text-center">Loading...</main>;
  }

  return (
    <main className="fade-in mx-auto flex w-full max-w-xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between gap-3">
        <Link href="/matches" className="btn btn-ghost btn-sm">Back to matches</Link>
        <p className="truncate text-sm font-semibold" style={{ color: "var(--muted)" }}>
          {other.name}
        </p>
      </div>

      <h1 className="section-title">Plan a date</h1>

      {message && (
        <p className="rounded-full bg-white px-4 py-2 text-center text-sm font-semibold text-rose-600 shadow">
          {message}
        </p>
      )}

      <section className="card flex flex-col gap-4">
        <div>
          <p className="text-lg font-bold" style={{ color: "var(--ink)" }}>
            Would you like to meet?
          </p>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Choose privately. {firstName(other.name)} sees nothing until you have both sent.
          </p>
        </div>

        {meet.incomingRequest && !sent && !meet.meetRevealed && (
          <div className="flex flex-col gap-2 rounded-2xl bg-pink-50 p-3">
            <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
              {firstName(other.name)} sent you a date request.
            </p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Choose your answer below and tap Sent to accept, or decline.
            </p>
            <button
              type="button"
              onClick={declineRequest}
              disabled={busy}
              className="btn btn-ghost btn-sm w-full"
            >
              Decline request
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={toggleMeet}
          disabled={busy || sent}
          className={meetOn ? "btn btn-primary" : "btn btn-ghost"}
        >
          {meetOn ? "I'd like to meet ✓" : "I'd like to meet"}
        </button>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-bold" style={{ color: "var(--ink)" }}>
            What are you looking for from this?
          </p>
          <div className="flex flex-wrap gap-2">
            {INTENTS.map((i) => {
              const selected = intentOn === i.value;
              const disabled = busy || sent || !meetOn;
              return (
                <button
                  key={i.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => chooseIntent(i.value)}
                  className="rounded-full border-2 px-4 py-2 text-sm font-semibold transition hover:scale-105 disabled:opacity-50"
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
        </div>

        {!sent && (
          <button
            type="button"
            onClick={sendInterest}
            disabled={busy || !pendingMeet || !pendingIntent}
            className="btn btn-primary"
          >
            {busy ? "Sending..." : "Sent"}
          </button>
        )}

        {sent && !meet.meetRevealed && (
          <p className="text-center text-sm" style={{ color: "var(--muted)" }}>
            Sent as {intentLabel(meet.myIntent)}. You'll both see each other's answers together, once they have sent theirs too.
          </p>
        )}

        {meet.meetRevealed && (
          <p className="rounded-2xl bg-pink-50 p-3 text-center font-semibold" style={{ color: "var(--ink)" }}>
            You both want to meet.
          </p>
        )}

        {meet.intentRevealed && (
          <p className="text-sm" style={{ color: "var(--ink)" }}>
            You chose {intentLabel(meet.myIntent)}. {firstName(other.name)} chose {intentLabel(meet.theirIntent)}.
          </p>
        )}
      </section>

      {meet.meetRevealed && (
        <section className="card flex flex-col gap-4">
          <div>
            <p className="text-lg font-bold" style={{ color: "var(--ink)" }}>Pick a date idea</p>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Three ideas, based on what you both like. For each one, find a place in Maps and paste it. Each of you picks one. When your picks match, that's the plan.
            </p>
          </div>

          {(!plan || plan.status === "none") && (
            <button type="button" onClick={getIdeas} disabled={busy} className="btn btn-primary">
              {busy ? "Thinking..." : "Get three date ideas"}
            </button>
          )}

          {plan?.ideas && !agreed && (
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
                  placeValue={
                    placeDrafts[i] !== undefined
                      ? placeDrafts[i]
                      : plan.myPick === i
                      ? plan.myPlace || ""
                      : ""
                  }
                  onPlaceChange={(v) => setPlaceDrafts((prev) => ({ ...prev, [i]: v }))}
                  onPick={() => pick(i)}
                  disabled={busy}
                />
              ))}
            </>
          )}

          {agreed && (
            <div className="flex flex-col gap-3">
              <p className="rounded-2xl bg-pink-50 p-3 text-center font-bold" style={{ color: "var(--ink)" }}>
                Plan agreed: {plan.ideas[plan.agreedIdx].title}
              </p>

              <PlaceLine label="Your place" value={plan.myPlace} />
              <PlaceLine label={`${firstName(other.name)}'s place`} value={plan.theirPlace} />

              <label className="text-sm font-bold" style={{ color: "var(--ink)" }}>When</label>
              <input
                type="datetime-local"
                className="field"
                value={planTime}
                onChange={(e) => setPlanTime(e.target.value)}
              />

              <label className="text-sm font-bold" style={{ color: "var(--ink)" }}>
                Area or landmark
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
                Only {firstName(other.name)}'s first name, the time, the area and the place are shared.
              </p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
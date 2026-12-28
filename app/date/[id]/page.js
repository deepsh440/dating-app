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

function Feedback({ text }) {
  return (
    <p className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-600">{text}</p>
  );
}

function PlaceView({ value }) {
  if (!value) return null;
  return (
    <div className="rounded-2xl bg-pink-50 p-3 text-sm" style={{ color: "var(--ink)" }}>
      {isLink(value) ? (
        <a href={value} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
          Open this place in Maps
        </a>
      ) : (
        <span className="font-semibold">{value}</span>
      )}
    </div>
  );
}

function ActivityCard({ idea, highlighted, children }) {
  return (
    <div
      className="flex flex-col gap-2 rounded-2xl border-2 p-4"
      style={{ borderColor: highlighted ? "var(--brand)" : "#f0d6e0" }}
    >
      <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
        {KIND_LABEL[idea.kind] || "Outing"}
      </p>
      <p className="font-bold" style={{ color: "var(--ink)" }}>{idea.title}</p>
      <p className="text-sm" style={{ color: "var(--ink)" }}>{idea.reason}</p>
      {children}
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
  const [placeDraft, setPlaceDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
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

  // Runs one database step, shows any error, clears the drafts on success, and refreshes.
  async function step(call, onSuccess) {
    setBusy(true);
    setMessage("");
    const { error } = await call();
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return false;
    }
    if (onSuccess) onSuccess();
    await load();
    return true;
  }

  // Sent means: you chose "I'd like to meet" and an answer, and pressed Sent.
  const sent = !!(meet && meet.myMeet && meet.myIntent);
  const meetOn = sent || pendingMeet;
  const intentOn = sent ? meet?.myIntent : pendingIntent;

  const chosen =
    plan?.ideas && plan.activityIdx != null ? plan.ideas[plan.activityIdx] : null;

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

  function sendInterest() {
    if (!pendingMeet || !pendingIntent) return;
    step(
      () =>
        supabase.rpc("save_meet_choice", {
          other: otherId,
          meet_flag: true,
          intent_value: pendingIntent,
        }),
      () => {
        setPendingMeet(false);
        setPendingIntent(null);
      }
    );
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

  function chooseActivity(idx) {
    step(() => supabase.rpc("choose_plan_activity", { other: otherId, idx }));
  }

  function respondActivity(accept) {
    step(
      () => supabase.rpc("respond_plan_activity", { other: otherId, accept, note: noteDraft }),
      () => setNoteDraft("")
    );
  }

  function choosePlace() {
    const text = placeDraft.trim();
    if (!text) {
      setMessage("Paste the place from Maps, or type its name.");
      return;
    }
    step(
      () => supabase.rpc("choose_plan_place", { other: otherId, place_in: text }),
      () => setPlaceDraft("")
    );
  }

  function respondPlace(accept) {
    step(
      () => supabase.rpc("respond_plan_place", { other: otherId, accept, note: noteDraft }),
      () => setNoteDraft("")
    );
  }

  function saveDetails() {
    if (!planTime) {
      setMessage("Choose a date and time first.");
      return;
    }
    step(() =>
      supabase.rpc("set_date_details", {
        other: otherId,
        when_at: new Date(planTime).toISOString(),
        area: planArea,
      })
    );
  }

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
    const where = plan.planArea || plan.placeText || "to be decided";
    const what = chosen ? chosen.title : "a date";
    return `I'm going on a date with ${firstName(other.name)}. When: ${when}. Where: ${where}. Plan: ${what}. Shared from Dating App.`;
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

  // The planning steps, always led by the person who sent their request first.
  function renderPlanning() {
    if (!plan) {
      return <p className="text-sm" style={{ color: "var(--muted)" }}>Loading the plan...</p>;
    }

    const stage = plan.status || "none";
    const name = firstName(other.name);
    const mine = !!plan.iAmRequester;
    const ideas = plan.ideas || [];
    const feedback = plan.feedback;

    const noteBox = (placeholder) => (
      <textarea
        className="field"
        rows={2}
        maxLength={200}
        placeholder={placeholder}
        value={noteDraft}
        onChange={(e) => setNoteDraft(e.target.value)}
      />
    );

    if (stage === "none") {
      return mine ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            You sent your request first, so you start the plan.
          </p>
          <button type="button" onClick={getIdeas} disabled={busy} className="btn btn-primary">
            {busy ? "Thinking..." : "Get three date ideas"}
          </button>
        </div>
      ) : (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Waiting for {name} to start planning. They'll suggest the first idea.
        </p>
      );
    }

    if (stage === "choose_activity") {
      if (!mine) {
        return (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Waiting for {name} to choose an activity.
          </p>
        );
      }
      return (
        <div className="flex flex-col gap-3">
          {feedback && <Feedback text={`${name} asked for something different: "${feedback}"`} />}
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Choose one activity. {name} will say yes, or suggest another.
          </p>
          {ideas.map((idea, i) => (
            <ActivityCard key={i} idea={idea}>
              <button
                type="button"
                onClick={() => chooseActivity(i)}
                disabled={busy}
                className="btn btn-ghost btn-sm w-full"
              >
                Choose this
              </button>
            </ActivityCard>
          ))}
        </div>
      );
    }

    if (stage === "confirm_activity") {
      if (mine) {
        return (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
              Waiting for {name} to say yes to your choice.
            </p>
            {ideas.map((idea, i) =>
              i === plan.activityIdx ? (
                <ActivityCard key={i} idea={idea} highlighted>
                  <p className="text-sm font-semibold" style={{ color: "var(--brand-dark)" }}>
                    Sent to {name}
                  </p>
                </ActivityCard>
              ) : (
                <ActivityCard key={i} idea={idea}>
                  <button
                    type="button"
                    onClick={() => chooseActivity(i)}
                    disabled={busy}
                    className="btn btn-ghost btn-sm w-full"
                  >
                    Send this one instead
                  </button>
                </ActivityCard>
              )
            )}
          </div>
        );
      }
      return (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            {name} chose this activity. Are you in?
          </p>
          {chosen && <ActivityCard idea={chosen} highlighted />}
          {noteBox("Optional note, e.g. could we do something quieter?")}
          <button
            type="button"
            onClick={() => respondActivity(true)}
            disabled={busy}
            className="btn btn-primary"
          >
            Yes, I'm in
          </button>
          <button
            type="button"
            onClick={() => respondActivity(false)}
            disabled={busy}
            className="btn btn-ghost"
          >
            Ask for a different one
          </button>
        </div>
      );
    }

    if (stage === "choose_place") {
      return (
        <div className="flex flex-col gap-3">
          {chosen && <ActivityCard idea={chosen} highlighted />}
          <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            Activity agreed. {mine ? "Now choose the place." : `Waiting for ${name} to choose the place.`}
          </p>
          {mine && (
            <>
              {feedback && <Feedback text={`${name} asked for a different place: "${feedback}"`} />}
              {chosen && (
                <a
                  href={chosen.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm w-full"
                >
                  Open Maps to find a place
                </a>
              )}
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                In Maps, open a place, tap Share, then Copy link. Come back here and paste it below, or type the place name.
              </p>
              <input
                className="field"
                maxLength={300}
                placeholder="Paste the Maps link or type the place name"
                value={placeDraft}
                onChange={(e) => setPlaceDraft(e.target.value)}
              />
              <button
                type="button"
                onClick={choosePlace}
                disabled={busy || !placeDraft.trim()}
                className="btn btn-primary"
              >
                Send place to {name}
              </button>
            </>
          )}
        </div>
      );
    }

    if (stage === "confirm_place") {
      if (mine) {
        return (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
              You sent this place. Waiting for {name} to say yes.
            </p>
            <PlaceView value={plan.placeText} />
          </div>
        );
      }
      return (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            {name} picked this place. Are you in?
          </p>
          <PlaceView value={plan.placeText} />
          {noteBox("Optional note, e.g. could we pick somewhere closer?")}
          <button
            type="button"
            onClick={() => respondPlace(true)}
            disabled={busy}
            className="btn btn-primary"
          >
            Yes, let's go there
          </button>
          <button
            type="button"
            onClick={() => respondPlace(false)}
            disabled={busy}
            className="btn btn-ghost"
          >
            Suggest a different place
          </button>
        </div>
      );
    }

    if (stage === "agreed") {
      return (
        <div className="flex flex-col gap-3">
          <p className="rounded-2xl bg-pink-50 p-3 text-center font-bold" style={{ color: "var(--ink)" }}>
            Plan agreed: {chosen?.title}
          </p>
          <PlaceView value={plan.placeText} />

          <label className="text-sm font-bold" style={{ color: "var(--ink)" }}>When</label>
          <input
            type="datetime-local"
            className="field"
            value={planTime}
            onChange={(e) => setPlanTime(e.target.value)}
          />

          <label className="text-sm font-bold" style={{ color: "var(--ink)" }}>Area or landmark</label>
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
            Only {name}'s first name, the time, the area and the place are shared.
          </p>
        </div>
      );
    }

    return null;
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
          <p className="rounded-2xl bg-pink-50 p-3 text-sm font-semibold" style={{ color: "var(--ink)" }}>
            {firstName(other.name)} sent you a date request. Choose your answer below and tap Sent to accept.
          </p>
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
            <p className="text-lg font-bold" style={{ color: "var(--ink)" }}>Plan the date</p>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              {plan?.iAmRequester
                ? "You sent your request first, so you lead. Each step is shared with them straight away."
                : `${firstName(other.name)} sent their request first, so they lead. You can accept each step or suggest a change.`}
            </p>
          </div>
          {renderPlanning()}
        </section>
      )}
    </main>
  );
}
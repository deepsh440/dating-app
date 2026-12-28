"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

const INTENTS = [
  { value: "serious", label: "Serious" },
  { value: "casual", label: "Casual" },
  { value: "friendship", label: "Friendship" },
];

const SAME_INTENT_LINES = {
  serious: "You're both looking for something serious. A lovely match of intentions.",
  casual: "You're both keeping it casual. Easy, fun, and no pressure.",
  friendship: "You're both looking for friendship. A great place to start.",
};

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

function timeNow() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function Banner({ tone, children }) {
  const styles = {
    good: { background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0" },
    redo: { background: "#fff7ed", color: "#c2410c", border: "1px solid #fed7aa" },
    info: { background: "#fdf2f8", color: "#9d174d", border: "1px solid #fbcfe8" },
  };
  return (
    <div className="rounded-2xl p-3 text-sm font-semibold" style={styles[tone] || styles.info}>
      {children}
    </div>
  );
}

// A note on its own line, under a label, so it reads as something the person added.
function NoteBlock({ who, where, note }) {
  if (!note) return null;
  return (
    <div className="rounded-2xl border p-3" style={{ borderColor: "#fbcfe8", background: "#fdf2f8" }}>
      <p className="text-xs font-bold" style={{ color: "#9d174d" }}>
        {who} added a note{where ? ` on the ${where}` : ""}:
      </p>
      <p className="mt-1 text-sm" style={{ color: "#2d1b2e" }}>
        {note}
      </p>
    </div>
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

function IntentLine({ mine, theirs, name }) {
  if (mine === theirs) {
    return (
      <div
        className="rounded-2xl p-4 text-center shadow-lg"
        style={{ background: "linear-gradient(135deg, #ff4d6d, #a855f7)" }}
      >
        <p className="text-xl">💞</p>
        <p className="mt-1 font-bold text-white">{SAME_INTENT_LINES[mine]}</p>
      </div>
    );
  }
  return (
    <p className="text-sm" style={{ color: "var(--ink)" }}>
      You chose {intentLabel(mine)}. {name} chose {intentLabel(theirs)}.
    </p>
  );
}

export default function DatePage() {
  const params = useParams();
  const router = useRouter();
  const otherId = params.id;

  const [status, setStatus] = useState("loading");
  const [other, setOther] = useState(null);
  const [meet, setMeet] = useState(null);
  const [plan, setPlan] = useState(null);
  const [pendingMeet, setPendingMeet] = useState(false);
  const [pendingIntent, setPendingIntent] = useState(null);
  const [placeDraft, setPlaceDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [update, setUpdate] = useState(null);
  const lastRef = useRef({ stage: null });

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
      noteChanges(p);
    }
  }

  // Works out what the other person just did, by comparing with the last stage seen.
  function noteChanges(p) {
    const name = firstName(other?.name);
    const before = lastRef.current.stage;
    const now = p.status;
    if (before === now) return;
    lastRef.current = { stage: now };
    if (before === null) return;

    if (p.iAmRequester) {
      if (before === "confirm_activity" && now === "choose_activity") {
        setUpdate({ tone: "redo", text: `${name} asked for a different activity`, feedback: p.feedback, at: timeNow() });
      } else if (before === "confirm_activity" && now === "choose_place") {
        setUpdate({ tone: "good", text: `${name} said yes to this activity. Now choose the place.`, note: p.activityNote, noteWhere: "activity", at: timeNow() });
      } else if (before === "confirm_place" && now === "choose_place") {
        setUpdate({ tone: "redo", text: `${name} asked for a different place`, feedback: p.feedback, at: timeNow() });
      } else if (before === "confirm_place" && now === "agreed") {
        setUpdate({ tone: "good", text: `${name} agreed to the place. The plan is set.`, note: p.placeNote, noteWhere: "place", at: timeNow() });
      }
    } else {
      if (now === "confirm_activity") {
        setUpdate({ tone: "info", text: `${name} chose an activity for you. Are you in?`, at: timeNow() });
      }
      if (now === "confirm_place") {
        setUpdate({ tone: "info", text: `${name} picked a place. Are you in?`, at: timeNow() });
      }
    }
  }

  async function step(call, onSuccess) {
    setBusy(true);
    setMessage("");
    setUpdate(null);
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

  async function requestIdeas() {
    setBusy(true);
    setMessage("");
    setUpdate(null);

    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token || "";

    try {
      const res = await fetch("/api/date-ideas", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ otherId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) setMessage(body.error || `Server error (${res.status}).`);
    } catch (err) {
      setMessage("Could not reach the server: " + err.message);
    }
    setBusy(false);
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

  // Shows what the other person did, with any note on its own line. Stays until you act again.
  function updateBanner() {
    if (!update) return null;
    return (
      <div className="flex flex-col gap-2">
        <Banner tone={update.tone}>
          <span>{update.text}</span>
          <span className="ml-2 text-xs font-normal opacity-70">{update.at}</span>
        </Banner>
        {update.feedback && (
          <NoteBlock who={firstName(other?.name)} note={update.feedback} where={null} />
        )}
        {update.note && (
          <NoteBlock who={firstName(other?.name)} note={update.note} where={update.noteWhere} />
        )}
      </div>
    );
  }

  function renderPlanning() {
    if (!plan) {
      return <p className="text-sm" style={{ color: "var(--muted)" }}>Loading the plan...</p>;
    }

    const stage = plan.status || "none";
    const name = firstName(other.name);
    const mine = !!plan.iAmRequester;
    const ideas = plan.ideas || [];
    const feedback = plan.feedback;

    if (stage === "none") {
      return mine ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            You sent your request first, so you start the plan.
          </p>
          <button type="button" onClick={requestIdeas} disabled={busy} className="btn btn-primary">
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
          {updateBanner()}
          {feedback && !update && (
            <div className="flex flex-col gap-2">
              <Banner tone="redo">{name} asked for a different activity</Banner>
              <NoteBlock who={name} note={feedback} where={null} />
            </div>
          )}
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
            {updateBanner()}
            <Banner tone="info">Sent to {name}. Waiting for their answer.</Banner>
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
          {updateBanner()}
          <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            {name} chose this activity. Are you in?
          </p>
          {chosen && <ActivityCard idea={chosen} highlighted />}
          <textarea
            className="field"
            rows={2}
            maxLength={200}
            placeholder="Optional note, e.g. could we do something quieter?"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
          />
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
          {updateBanner()}
          {chosen && <ActivityCard idea={chosen} highlighted />}
          {mine && plan.activityNote && !update && (
            <NoteBlock who={name} where="activity" note={plan.activityNote} />
          )}
          {!mine && (
            <Banner tone="good">You said yes to this activity. Waiting for {name} to choose the place.</Banner>
          )}
          {mine && (
            <>
              {feedback && !update && (
                <div className="flex flex-col gap-2">
                  <Banner tone="redo">{name} asked for a different place</Banner>
                  <NoteBlock who={name} note={feedback} where={null} />
                </div>
              )}
              <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
                Activity agreed. Now choose the place.
              </p>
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
            {updateBanner()}
            <Banner tone="info">You sent this place. Waiting for {name} to say yes.</Banner>
            <PlaceView value={plan.placeText} />
          </div>
        );
      }
      return (
        <div className="flex flex-col gap-3">
          {updateBanner()}
          <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            {name} picked this place. Are you in?
          </p>
          <PlaceView value={plan.placeText} />
          <textarea
            className="field"
            rows={2}
            maxLength={200}
            placeholder="Optional note, e.g. could we pick somewhere closer?"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
          />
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
            Ask for a different place
          </button>
        </div>
      );
    }

    if (stage === "agreed") {
      return (
        <div className="flex flex-col gap-4">
          {updateBanner()}
          <Banner tone="good">Plan agreed: {chosen?.title}</Banner>

          {mine && !update && plan.activityNote && (
            <NoteBlock who={name} where="activity" note={plan.activityNote} />
          )}
          {mine && !update && plan.placeNote && (
            <NoteBlock who={name} where="place" note={plan.placeNote} />
          )}

          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Activity</p>
            <p className="font-bold" style={{ color: "var(--ink)" }}>{chosen?.title}</p>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Place</p>
            <PlaceView value={plan.placeText} />
          </div>

          <button
            type="button"
            onClick={() => router.push(`/chat/${otherId}`)}
            className="btn btn-primary w-full"
          >
            Open messages to plan the time
          </button>

          <p className="text-center text-xs" style={{ color: "var(--muted)" }}>
            Agree the time and meeting point with {name} in the chat.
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
          <IntentLine mine={meet.myIntent} theirs={meet.theirIntent} name={firstName(other.name)} />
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
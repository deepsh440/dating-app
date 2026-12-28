"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { getPhotoUrl } from "../../lib/photos";

// A date request pop-up disappears after this long. It stays in the bell until it's answered.
const REQUEST_POPUP_SECONDS = 6;

// Only these kinds of update show as a pop-up here. Plan updates appear on the plan page itself.
const POPUP_KINDS = ["request_received", "both_sent", "declined"];

function requestText(n) {
  const name = n.name || "Your match";
  switch (n.kind) {
    case "request_received":
      return `${name} sent you a date request.`;
    case "both_sent":
      return `${name} also sent a date request.`;
    case "declined":
      return `${name} declined your date request.`;
    default:
      return "";
  }
}

export default function MatchesPage() {
  const router = useRouter();
  const [status, setStatus] = useState("loading");
  const [matches, setMatches] = useState([]);
  const [meetStates, setMeetStates] = useState({});
  const [planned, setPlanned] = useState([]);
  const [popups, setPopups] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState("");
  const matchesRef = useRef([]);
  const shownNotices = useRef(new Set());

  useEffect(() => {
    load();
    const timer = setInterval(() => refreshLive(), 5000);
    return () => clearInterval(timer);
  }, []);

  // Each pop-up removes itself after a few seconds. The request remains in the bell.
  useEffect(() => {
    if (popups.length === 0) return;
    const timers = popups.map((n) =>
      setTimeout(() => {
        setPopups((prev) => prev.filter((x) => x.id !== n.id));
      }, REQUEST_POPUP_SECONDS * 1000)
    );
    return () => timers.forEach(clearTimeout);
  }, [popups]);

  async function load() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("noUser");
      return;
    }
    const myId = userData.user.id;

    const { data: likes } = await supabase.from("likes").select("from_id, to_id");
    const iLiked = new Set((likes || []).filter((l) => l.from_id === myId).map((l) => l.to_id));
    const likedMe = new Set((likes || []).filter((l) => l.to_id === myId).map((l) => l.from_id));
    const matchIds = [...iLiked].filter((id) => likedMe.has(id));

    if (matchIds.length === 0) {
      matchesRef.current = [];
      setMatches([]);
      setMeetStates({});
      setPlanned([]);
      setStatus("ready");
      return;
    }

    const { data: profiles } = await supabase
      .from("profiles")
      .select("*")
      .in("id", matchIds);

    const list = await Promise.all(
      (profiles || []).map(async (p) => ({
        ...p,
        photoUrl: await getPhotoUrl(p.photo_path),
      }))
    );

    matchesRef.current = list;
    setMatches(list);
    setStatus("ready");
    await refreshLive(list);
  }

  async function refreshLive(listArg) {
    const source = listArg || matchesRef.current;

    const pairs = await Promise.all(
      source.map(async (p) => {
        const { data } = await supabase.rpc("meet_state", { other: p.id });
        return [p.id, data || {}];
      })
    );
    setMeetStates(Object.fromEntries(pairs));

    const { data: pl } = await supabase.rpc("planned_with");
    setPlanned(Array.isArray(pl) ? pl : []);

    // Only request-related updates become pop-ups. Each one is shown once.
    const { data: nt } = await supabase.rpc("my_plan_notices");
    const fresh = (Array.isArray(nt) ? nt : []).filter(
      (n) => POPUP_KINDS.includes(n.kind) && !shownNotices.current.has(n.id)
    );
    if (fresh.length) {
      fresh.forEach((n) => shownNotices.current.add(n.id));
      setPopups((prev) => [...prev, ...fresh]);
    }
    // Every notice is marked as seen, so it doesn't come back as a pop-up again.
    const everything = Array.isArray(nt) ? nt : [];
    if (everything.length) {
      await supabase.rpc("mark_plan_notices_seen", { ids: everything.map((n) => n.id) });
    }
  }

  // Closing a request pop-up without opening it counts as declining it.
  async function closePopup(n) {
    setPopups((prev) => prev.filter((x) => x.id !== n.id));
    if (n.kind === "request_received") {
      const { error } = await supabase.rpc("decline_meet_request", { other: n.otherId });
      if (error) {
        setMessage(error.message);
        return;
      }
      await refreshLive();
    }
  }

  function openPopup(n) {
    setPopups((prev) => prev.filter((x) => x.id !== n.id));
    router.push(`/date/${n.otherId}`);
  }

  function isWaiting(id) {
    const st = meetStates[id];
    return !!(st && st.myMeet && st.myIntent && !st.meetRevealed);
  }

  function isPlanned(id) {
    return planned.includes(id);
  }

  async function withdraw(id) {
    setBusyId(id);
    setMessage("");
    const { error } = await supabase.rpc("withdraw_meet_choice", { other: id });
    setBusyId(null);
    if (error) {
      setMessage(error.message);
      return;
    }
    await refreshLive();
  }

  function openConversation(m, prompt) {
    const quote = prompt
      ? `?prompt=${encodeURIComponent(prompt.prompt)}&answer=${encodeURIComponent(prompt.answer)}`
      : "";
    router.push(`/chat/${m.id}${quote}`);
  }

  if (status === "loading") {
    return <main className="p-8 text-center">Loading...</main>;
  }

  if (status === "noUser") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>You need to sign up first.</p>
        <Link href="/signup" className="btn btn-primary">Go to signup</Link>
      </main>
    );
  }

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-6xl flex-col items-center gap-4 px-3 py-6">
      <h1 className="section-title">Your matches</h1>

      {popups.map((n) => (
        <div
          key={n.id}
          className="flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-lg"
        >
          <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            {requestText(n)}
          </p>
          <div className="flex shrink-0 gap-2">
            {n.kind !== "declined" && (
              <button type="button" onClick={() => openPopup(n)} className="btn btn-primary btn-sm">
                Open
              </button>
            )}
            <button type="button" onClick={() => closePopup(n)} className="btn btn-ghost btn-sm">
              {n.kind === "request_received" ? "Decline" : "Close"}
            </button>
          </div>
        </div>
      ))}

      {message && (
        <p className="rounded-full bg-white px-4 py-2 text-center text-sm font-semibold text-rose-600 shadow">
          {message}
        </p>
      )}

      <p className="text-sm" style={{ color: "var(--muted)" }}>
        {matches.length} {matches.length === 1 ? "match" : "matches"}
      </p>

      {matches.length === 0 ? (
        <p className="card text-center">
          No matches yet. Like someone on Browse, and when they like you back, they'll appear here.
        </p>
      ) : (
        <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {matches.map((m) => {
            const firstPrompt = Array.isArray(m.prompts)
              ? m.prompts.find((x) => x && x.prompt && x.answer)
              : null;
            return (
              <div key={m.id} className="card relative flex flex-col items-center gap-2 p-3">
                {m.photoUrl ? (
                  <img
                    src={m.photoUrl}
                    alt={m.name}
                    className="aspect-[3/4] w-full rounded-xl object-cover"
                  />
                ) : (
                  <div
                    className="flex aspect-[3/4] w-full items-center justify-center rounded-xl text-xs"
                    style={{ background: "#fff0f5", color: "var(--muted)" }}
                  >
                    No photo
                  </div>
                )}

                <h2 className="w-full truncate text-center text-base font-bold">
                  {m.name}, {m.age}
                  {m.profession && (
                    <span className="font-normal" style={{ color: "var(--muted)" }}>
                      {" "}({m.profession})
                    </span>
                  )}
                </h2>

                {m.city && (
                  <p className="w-full truncate text-center text-xs" style={{ color: "var(--muted)" }}>
                    {m.city}
                  </p>
                )}

                {firstPrompt && (
                  <div className="w-full rounded-xl bg-pink-50 p-2 text-center">
                    <p className="text-[11px] font-semibold" style={{ color: "var(--muted)" }}>
                      {firstPrompt.prompt}
                    </p>
                    <p className="text-xs font-bold" style={{ color: "var(--ink)" }}>
                      {firstPrompt.answer}
                    </p>
                    <button
                      type="button"
                      onClick={() => openConversation(m, firstPrompt)}
                      className="btn btn-ghost btn-sm mt-2 w-full"
                    >
                      Reply to this
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => openConversation(m, null)}
                  className="btn btn-primary btn-sm w-full"
                >
                  Message
                </button>

                {isPlanned(m.id) ? (
                  <>
                    <p
                      className="w-full rounded-full px-3 py-2 text-center text-xs font-bold text-white"
                      style={{ background: "linear-gradient(90deg, var(--brand), #ff758f)" }}
                    >
                      Already planned a date
                    </p>
                    <Link href={`/date/${m.id}`} className="btn btn-ghost btn-sm w-full">
                      Open plan
                    </Link>
                  </>
                ) : isWaiting(m.id) ? (
                  <button
                    type="button"
                    onClick={() => withdraw(m.id)}
                    disabled={busyId === m.id}
                    className="btn btn-ghost btn-sm w-full"
                  >
                    {busyId === m.id ? "Withdrawing..." : "Withdraw date request"}
                  </button>
                ) : (
                  <Link href={`/date/${m.id}`} className="btn btn-primary btn-sm w-full">
                    Plan a date
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
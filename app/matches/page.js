"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { getPhotoUrl } from "../../lib/photos";

export default function MatchesPage() {
  const router = useRouter();
  const [status, setStatus] = useState("loading");
  const [matches, setMatches] = useState([]);
  const [meetStates, setMeetStates] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    load();
  }, []);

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
      setMatches([]);
      setMeetStates({});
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

    // Each person's own plan state with each match. Only your own answers are returned.
    const pairs = await Promise.all(
      list.map(async (p) => {
        const { data } = await supabase.rpc("meet_state", { other: p.id });
        return [p.id, data || {}];
      })
    );

    setMeetStates(Object.fromEntries(pairs));
    setMatches(list);
    setStatus("ready");
  }

  // You've sent your interest and they haven't yet: show Withdraw in the Plan a date spot.
  function isWaiting(id) {
    const st = meetStates[id];
    return !!(st && st.myMeet && st.myIntent && !st.meetRevealed);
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
    await load();
  }

  // Opens the conversation. A reply passes the prompt in the address, so the chat can quote it.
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

                {isWaiting(m.id) ? (
                  <button
                    type="button"
                    onClick={() => withdraw(m.id)}
                    disabled={busyId === m.id}
                    className="btn btn-ghost btn-sm w-full"
                  >
                    {busyId === m.id ? "Withdrawing..." : "Withdraw"}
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
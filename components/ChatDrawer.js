"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { getPhotoUrl } from "../../lib/photos";
import ChatDrawer from "../../components/ChatDrawer";

export default function MatchesPage() {
  const [status, setStatus] = useState("loading");
  const [me, setMe] = useState(null);
  const [matches, setMatches] = useState([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInitial, setChatInitial] = useState(null);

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
    setMe(myId);

    const { data: likes } = await supabase.from("likes").select("from_id, to_id");
    const iLiked = new Set((likes || []).filter((l) => l.from_id === myId).map((l) => l.to_id));
    const likedMe = new Set((likes || []).filter((l) => l.to_id === myId).map((l) => l.from_id));
    const matchIds = [...iLiked].filter((id) => likedMe.has(id));

    if (matchIds.length === 0) {
      setMatches([]);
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

    setMatches(list);
    setStatus("ready");
  }

  // Opens the chat on this page. A reply carries the prompt separately, not in the text.
  function openChat(m, replyTo) {
    setChatInitial({
      id: m.id,
      name: m.name,
      photoUrl: m.photoUrl,
      replyTo,
      nonce: Date.now(),
    });
    setChatOpen(true);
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
                      onClick={() =>
                        openChat(m, { prompt: firstPrompt.prompt, answer: firstPrompt.answer })
                      }
                      className="btn btn-ghost btn-sm mt-2 w-full"
                    >
                      Reply to this
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => openChat(m, null)}
                  className="btn btn-primary btn-sm w-full"
                >
                  Message
                </button>
              </div>
            );
          })}
        </div>
      )}

      {me && (
        <ChatDrawer
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          myId={me}
          onChange={() => {}}
          initial={chatInitial}
        />
      )}
    </main>
  );
}
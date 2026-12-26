"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { getPhotoUrl } from "../../lib/photos";

// Opens the chat panel for one person, optionally with text already typed in.
function openChat(detail) {
  window.dispatchEvent(
    new CustomEvent("open-chat", { detail: { ...detail, nonce: Date.now() } })
  );
}

export default function MatchesPage() {
  const [status, setStatus] = useState("loading");
  const [matches, setMatches] = useState([]);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("noUser");
      return;
    }
    const me = userData.user.id;

    const { data: likes } = await supabase.from("likes").select("from_id, to_id");
    const iLiked = new Set((likes || []).filter((l) => l.from_id === me).map((l) => l.to_id));
    const likedMe = new Set((likes || []).filter((l) => l.to_id === me).map((l) => l.from_id));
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

  function replyTo(m, prompt) {
    openChat({
      id: m.id,
      name: m.name,
      photoUrl: m.photoUrl,
      prefill: `Re: "${prompt.answer}" `,
    });
  }

  function messageOnly(m) {
    openChat({ id: m.id, name: m.name, photoUrl: m.photoUrl, prefill: "" });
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
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 p-6">
      <h1 className="section-title">Your matches</h1>

      {matches.length === 0 && (
        <p className="card text-center">
          No matches yet. Like someone on Browse, and when they like you back, they'll appear here.
        </p>
      )}

      {matches.map((m) => {
        const prompts = Array.isArray(m.prompts)
          ? m.prompts.filter((x) => x && x.prompt && x.answer)
          : [];
        return (
          <div key={m.id} className="card flex flex-col gap-4 sm:flex-row">
            <div className="flex shrink-0 flex-col items-center gap-2 sm:w-48">
              {m.photoUrl ? (
                <img
                  src={m.photoUrl}
                  alt={m.name}
                  className="aspect-[3/4] w-full rounded-2xl object-cover"
                />
              ) : (
                <div
                  className="flex aspect-[3/4] w-full items-center justify-center rounded-2xl text-xs"
                  style={{ background: "#fff0f5", color: "var(--muted)" }}
                >
                  No photo
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col gap-3">
              <div>
                <h2 className="text-xl font-bold">
                  {m.name}, {m.age}
                  {m.profession && (
                    <span className="font-normal" style={{ color: "var(--muted)" }}>
                      {" "}({m.profession})
                    </span>
                  )}
                </h2>
                {m.city && (
                  <p className="text-sm" style={{ color: "var(--muted)" }}>{m.city}</p>
                )}
              </div>

              {m.bio && <p>{m.bio}</p>}

              {prompts.map((p, i) => (
                <div key={i} className="rounded-2xl bg-pink-50 p-3">
                  <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                    {p.prompt}
                  </p>
                  <p className="mt-1 font-semibold" style={{ color: "var(--ink)" }}>
                    {p.answer}
                  </p>
                  <button
                    type="button"
                    onClick={() => replyTo(m, p)}
                    className="btn btn-ghost btn-sm mt-2"
                  >
                    Reply to this
                  </button>
                </div>
              ))}

              <button type="button" onClick={() => messageOnly(m)} className="btn btn-primary">
                Message {m.name}
              </button>
            </div>
          </div>
        );
      })}
    </main>
  );
}
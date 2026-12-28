"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { loadActivity, ACTIVITY_LIMIT, markSeen } from "../../lib/activity";

function timeAgo(iso) {
  const mins = Math.floor(Math.max(0, Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export default function NotificationsPage() {
  const [status, setStatus] = useState("loading");
  const [items, setItems] = useState([]);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setStatus("noUser");
        return;
      }
      const me = userData.user.id;

      // Date requests you haven't answered yet. These stay here until you answer them.
      const { data: pending } = await supabase.rpc("my_pending_requests");
      setRequests(Array.isArray(pending) ? pending : []);

      const list = await loadActivity(me);
      setItems(list);
      markSeen();
    } catch (err) {
      setError(err.message);
    }
    setStatus("ready");
  }

  if (status === "loading") {
    return <main className="p-8 text-center">Loading...</main>;
  }

  if (status === "noUser") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>Log in to see your notifications.</p>
        <Link href="/login" className="btn btn-primary">Log in</Link>
      </main>
    );
  }

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-4 px-3 py-6">
      <h1 className="section-title">Notifications</h1>

      {error && <p className="card text-center text-sm text-rose-600">Could not load: {error}</p>}

      <section className="flex flex-col gap-3">
        <p className="text-sm font-bold" style={{ color: "var(--ink)" }}>
          Pending date requests
        </p>
        {requests.length === 0 ? (
          <p className="card text-center text-sm" style={{ color: "var(--muted)" }}>
            No date requests waiting for an answer.
          </p>
        ) : (
          requests.map((r) => (
            <Link
              key={r.otherId}
              href={`/date/${r.otherId}`}
              className="card flex items-center justify-between gap-3 p-4"
            >
              <div className="min-w-0">
                <p className="truncate font-bold" style={{ color: "var(--ink)" }}>
                  Date request from {r.name || "a match"}
                </p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  Pending. Tap to answer.
                </p>
              </div>
              <span className="btn btn-primary btn-sm shrink-0">Answer</span>
            </Link>
          ))
        )}
      </section>

      <section className="flex flex-col gap-3">
        <p className="text-sm font-bold" style={{ color: "var(--ink)" }}>
          Recent activity
        </p>
        {items.length === 0 ? (
          <p className="card text-center text-sm" style={{ color: "var(--muted)" }}>
            Nothing yet. When someone likes you or you match, it will show up here.
          </p>
        ) : (
          items.map((n, i) => {
            const name = n.person.name;
            const isMatch = n.kind === "match";
            const href = isMatch ? `/chat/${n.id}` : "/browse";
            const title = isMatch ? `You matched with ${name}` : `${name} liked you`;
            const sub = isMatch ? "Say hello in messages" : "Like them back on Browse to match";

            return (
              <Link key={`${n.kind}-${n.id}-${i}`} href={href} className="card flex items-center gap-3 p-3">
                {n.person.photoUrl ? (
                  <img src={n.person.photoUrl} alt={name} className="h-12 w-12 shrink-0 rounded-full object-cover" />
                ) : (
                  <div className="h-12 w-12 shrink-0 rounded-full bg-pink-100" />
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{title}</p>
                  <p className="truncate text-sm" style={{ color: "var(--muted)" }}>{sub}</p>
                </div>

                <span className="shrink-0 text-xs" style={{ color: "var(--muted)" }}>
                  {timeAgo(n.at)}
                </span>
              </Link>
            );
          })
        )}
      </section>

      <Link href="/chat" className="btn btn-ghost btn-sm self-center">
        Back to messages
      </Link>
    </main>
  );
}
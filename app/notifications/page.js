"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { getPhotoUrl } from "../../lib/photos";

function formatTime(iso) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString([], { day: "numeric", month: "short" });
}

export default function ChatListPage() {
  const [status, setStatus] = useState("loading");
  const [myId, setMyId] = useState(null);
  const [contacts, setContacts] = useState([]);

  useEffect(() => {
    async function init() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setStatus("noUser");
        return;
      }
      setMyId(userData.user.id);
      setStatus("ready");
    }
    init();
  }, []);

  useEffect(() => {
    if (!myId) return;
    load(myId);
    const timer = setInterval(() => load(myId), 5000);
    return () => clearInterval(timer);
  }, [myId]);

  async function load(me) {
    const { data: likes } = await supabase.from("likes").select("from_id, to_id");
    const iLiked = new Set((likes || []).filter((l) => l.from_id === me).map((l) => l.to_id));
    const likedMe = new Set((likes || []).filter((l) => l.to_id === me).map((l) => l.from_id));
    const matchIds = [...iLiked].filter((id) => likedMe.has(id));

    if (matchIds.length === 0) {
      setContacts([]);
      return;
    }

    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, name, photo_path")
      .in("id", matchIds);

    const { data: unreadRows } = await supabase
      .from("messages")
      .select("from_id")
      .eq("to_id", me)
      .is("read_at", null);

    const counts = {};
    (unreadRows || []).forEach((m) => {
      counts[m.from_id] = (counts[m.from_id] || 0) + 1;
    });

    const { data: recent } = await supabase
      .from("messages")
      .select("from_id, to_id, body, created_at")
      .or(`from_id.eq.${me},to_id.eq.${me}`)
      .order("created_at", { ascending: false })
      .limit(500);

    const lastMap = {};
    (recent || []).forEach((m) => {
      const other = m.from_id === me ? m.to_id : m.from_id;
      if (!lastMap[other]) lastMap[other] = m;
    });

    const list = await Promise.all(
      (profiles || []).map(async (p) => ({
        ...p,
        photoUrl: await getPhotoUrl(p.photo_path),
        unread: counts[p.id] || 0,
        last: lastMap[p.id] || null,
      }))
    );

    list.sort((a, b) =>
      (b.last?.created_at || "").localeCompare(a.last?.created_at || "")
    );
    setContacts(list);
  }

  if (status === "loading") {
    return <main className="p-8 text-center">Loading...</main>;
  }

  if (status === "noUser") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>Log in to see your messages.</p>
        <Link href="/login" className="btn btn-primary">Log in</Link>
      </main>
    );
  }

  const totalUnread = contacts.reduce((sum, c) => sum + c.unread, 0);
  const peopleWithNew = contacts.filter((c) => c.unread > 0).length;

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-4 px-3 py-6">
      <h1 className="section-title">Messages</h1>

      <div className="flex justify-center">
        <Link href="/notifications" className="btn btn-ghost btn-sm">
          Notifications
        </Link>
      </div>

      <p className="text-center text-sm" style={{ color: "var(--muted)" }}>
        {totalUnread > 0
          ? `${totalUnread} new from ${peopleWithNew} ${peopleWithNew === 1 ? "person" : "people"}`
          : "No new messages"}
      </p>

      {contacts.length === 0 ? (
        <p className="card text-center">
          No matches yet. Like someone on Browse, and when they like you back, you can message them here.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {contacts.map((c) => (
            <Link key={c.id} href={`/chat/${c.id}`} className="card flex items-center gap-3 p-3">
              {c.photoUrl ? (
                <img src={c.photoUrl} alt={c.name} className="h-14 w-14 shrink-0 rounded-full object-cover" />
              ) : (
                <div className="h-14 w-14 shrink-0 rounded-full bg-pink-100" />
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-bold">{c.name}</span>
                  {c.last && (
                    <span className="shrink-0 text-xs" style={{ color: "var(--muted)" }}>
                      {formatTime(c.last.created_at)}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`truncate text-sm ${c.unread > 0 ? "font-semibold" : ""}`}
                    style={{ color: c.unread > 0 ? "var(--ink)" : "var(--muted)" }}
                  >
                    {c.last
                      ? `${c.last.from_id === myId ? "You: " : ""}${c.last.body}`
                      : "Say hello 👋"}
                  </span>

                  {c.unread > 0 && (
                    <span
                      className="shrink-0 rounded-full px-2 py-0.5 text-xs font-bold text-white"
                      style={{ background: "linear-gradient(90deg, var(--brand), var(--accent))" }}
                    >
                      {c.unread}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
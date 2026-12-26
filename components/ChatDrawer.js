"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { getPhotoUrl } from "../lib/photos";
import SafetyMenu from "./SafetyMenu";
import ContactExchange from "./ContactExchange";

function formatTime(iso) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString([], { day: "numeric", month: "short" });
}

const EMPTY_WITH_LOGIN = "Log in to see your messages and matches.";
const EMPTY_NO_MATCHES =
  "No matches yet. When you like someone and they like you back, you can chat with them here. Start on Browse.";

export default function ChatDrawer({ open, onClose, myId, onChange, initial }) {
  const [contacts, setContacts] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  // Opened from a reply button: jump straight to that person with the text filled in.
  useEffect(() => {
    if (open && initial && initial.id) {
      setActive({
        id: initial.id,
        name: initial.name,
        photoUrl: initial.photoUrl,
        unread: 0,
        last: null,
      });
      setText(initial.prefill || "");
    }
  }, [open, initial]);

  useEffect(() => {
    if (open && myId && !active) {
      loadContacts();
      const timer = setInterval(loadContacts, 5000);
      return () => clearInterval(timer);
    }
  }, [open, myId, active]);

  useEffect(() => {
    if (!open) setActive(null);
  }, [open]);

  useEffect(() => {
    if (!open || !active) return;
    loadMessages(active.id);
    const timer = setInterval(() => loadMessages(active.id), 3000);
    return () => clearInterval(timer);
  }, [open, active]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function loadContacts() {
    const { data: likes } = await supabase.from("likes").select("from_id, to_id");
    const iLiked = new Set((likes || []).filter((l) => l.from_id === myId).map((l) => l.to_id));
    const likedMe = new Set((likes || []).filter((l) => l.to_id === myId).map((l) => l.from_id));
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
      .eq("to_id", myId)
      .is("read_at", null);

    const counts = {};
    (unreadRows || []).forEach((m) => {
      counts[m.from_id] = (counts[m.from_id] || 0) + 1;
    });

    const { data: recent } = await supabase
      .from("messages")
      .select("from_id, to_id, body, created_at")
      .or(`from_id.eq.${myId},to_id.eq.${myId}`)
      .order("created_at", { ascending: false })
      .limit(500);

    const lastMap = {};
    (recent || []).forEach((m) => {
      const other = m.from_id === myId ? m.to_id : m.from_id;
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

  async function loadMessages(otherId) {
    const { data } = await supabase
      .from("messages")
      .select("*")
      .or(
        `and(from_id.eq.${myId},to_id.eq.${otherId}),and(from_id.eq.${otherId},to_id.eq.${myId})`
      )
      .order("created_at", { ascending: true });

    setMessages(data || []);

    const { data: marked } = await supabase
      .from("messages")
      .update({ read_at: new Date().toISOString() })
      .eq("to_id", myId)
      .eq("from_id", otherId)
      .is("read_at", null)
      .select("id");

    if (marked && marked.length > 0) onChange?.();
  }

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body || !active || sending) return;

    setSending(true);
    setError("");

    const { data, error: rpcError } = await supabase.rpc("send_message", {
      to_user: active.id,
      msg: body,
    });

    setSending(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    if (data && data.ok === false) {
      setError(data.message);
      return;
    }

    setText("");
    loadMessages(active.id);
  }

  function goBack() {
    setActive(null);
  }

  if (!open) return null;

  const totalUnread = contacts.reduce((sum, c) => sum + c.unread, 0);
  const peopleWithNew = contacts.filter((c) => c.unread > 0).length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fade-in flex h-full w-full max-w-sm flex-col bg-white shadow-2xl"
      >
        {!active ? (
          <>
            <div className="flex items-center justify-between border-b p-4">
              <div>
                <h2 className="brand-text text-xl font-extrabold">Messages</h2>
                <p className="text-sm" style={{ color: "var(--muted)" }}>
                  {totalUnread > 0
                    ? `${totalUnread} new from ${peopleWithNew} ${peopleWithNew === 1 ? "person" : "people"}`
                    : "No new messages"}
                </p>
              </div>
              <button onClick={onClose} className="btn btn-ghost btn-sm">Close</button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {contacts.length === 0 && (
                <p className="p-4 text-center" style={{ color: "var(--muted)" }}>
                  {myId ? EMPTY_NO_MATCHES : EMPTY_WITH_LOGIN}
                </p>
              )}

              {contacts.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActive(c)}
                  className="mb-2 flex w-full items-center gap-3 rounded-2xl p-3 text-left transition hover:bg-pink-50"
                >
                  {c.photoUrl ? (
                    <img src={c.photoUrl} alt={c.name} className="h-12 w-12 shrink-0 rounded-full object-cover" />
                  ) : (
                    <div className="h-12 w-12 shrink-0 rounded-full bg-pink-100" />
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
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b p-4">
              <button onClick={goBack} className="btn btn-ghost btn-sm">Back</button>
              {active.photoUrl && (
                <img src={active.photoUrl} alt={active.name} className="h-10 w-10 rounded-full object-cover" />
              )}
              <h2 className="text-lg font-bold">{active.name}</h2>
              <div className="ml-auto">
                <SafetyMenu
                  otherId={active.id}
                  otherName={active.name}
                  myId={myId}
                  onDone={goBack}
                />
              </div>
            </div>

            <div className="p-4 pb-0">
              <ContactExchange myId={myId} otherId={active.id} otherName={active.name} />
            </div>

            <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
              {messages.length === 0 && (
                <p className="text-center" style={{ color: "var(--muted)" }}>
                  Say hello to {active.name}!
                </p>
              )}
              {messages.map((m) => {
                const mine = m.from_id === myId;
                return (
                  <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div
                      className="max-w-[75%] rounded-2xl px-4 py-2 text-sm shadow"
                      style={{
                        background: mine ? "linear-gradient(90deg, var(--brand), #ff758f)" : "#f5e9ff",
                        color: mine ? "#fff" : "var(--ink)",
                      }}
                    >
                      {m.body}
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {error && (
              <p className="mx-4 mb-2 rounded-full bg-rose-50 px-4 py-2 text-center text-sm text-rose-600">
                {error}
              </p>
            )}

            <form onSubmit={send} className="flex gap-2 border-t p-4">
              <input
                className="field"
                placeholder="Type a message"
                maxLength={500}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button type="submit" disabled={sending} className="btn btn-primary btn-sm">
                {sending ? "..." : "Send"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
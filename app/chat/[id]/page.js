"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import { getPhotoUrl } from "../../../lib/photos";
import ContactExchange from "../../../components/ContactExchange";
import "../chat-bubbles.css";

const REASONS = [
  { value: "harassment", label: "Harassment or abusive messages" },
  { value: "scam_or_fake", label: "Scam or fake profile" },
  { value: "inappropriate_photos", label: "Inappropriate photos" },
  { value: "made_me_uncomfortable", label: "Made me uncomfortable" },
  { value: "other", label: "Something else" },
];

const ONLINE_WINDOW_MS = 60000;
const TYPING_WINDOW_MS = 5000;
const TYPING_SEND_GAP_MS = 2000;

// Soft romantic backdrop behind the messages. Same in light and dark themes.
const LOVE_BACKDROP = `
  radial-gradient(circle at 15% 20%, rgba(255, 143, 163, 0.22) 0, transparent 40%),
  radial-gradient(circle at 85% 75%, rgba(168, 85, 247, 0.20) 0, transparent 42%),
  linear-gradient(160deg, rgba(255, 228, 236, 0.55), rgba(233, 220, 255, 0.55))
`;

// Popup styles use fixed colours, so the theme can't change them.
const POPUP_BTN = {
  width: "100%",
  padding: "0.7rem 1rem",
  borderRadius: "9999px",
  fontWeight: 600,
  cursor: "pointer",
  border: "2px solid #ffd1dc",
  background: "#ffffff",
  color: "#e11d48",
};
const POPUP_PRIMARY = {
  ...POPUP_BTN,
  border: "none",
  background: "linear-gradient(90deg, #ff4d6d, #ff758f)",
  color: "#ffffff",
};
const POPUP_QUIET = {
  ...POPUP_BTN,
  border: "none",
  background: "transparent",
  color: "#7c5c7e",
};
const POPUP_TEXT = { color: "#2d1b2e", fontSize: "0.9rem", margin: 0 };
const POPUP_MUTED = { color: "#7c5c7e", fontSize: "0.8rem", margin: 0 };
const POPUP_ERROR = { color: "#e11d48", fontSize: "0.85rem", margin: 0, fontWeight: 600 };
const POPUP_SELECT = {
  width: "100%",
  padding: "0.7rem 1rem",
  borderRadius: "1rem",
  border: "2px solid #f0d6e0",
  background: "#ffffff",
  color: "#2d1b2e",
};

function HeartsLayer() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.18]"
      viewBox="0 0 400 400"
      preserveAspectRatio="xMidYMid slice"
    >
      <path d="M60 90c-6-10-20-6-17 6 2 8 17 16 17 16s15-8 17-16c3-12-11-16-17-6z" fill="#ff4d6d" />
      <path d="M330 70c-5-8-16-5-14 5 2 6 14 13 14 13s12-7 14-13c2-10-9-13-14-5z" fill="#c084fc" />
      <path d="M300 330c-6-10-20-6-17 6 2 8 17 16 17 16s15-8 17-16c3-12-11-16-17-6z" fill="#ff8fa3" />
      <path d="M40 320c-4-7-13-4-11 4 2 5 11 11 11 11s9-6 11-11c2-8-7-11-11-4z" fill="#a855f7" />
      <path d="M200 40c-4-7-13-4-11 4 2 5 11 11 11 11s9-6 11-11c2-8-7-11-11-4z" fill="#ff8fa3" />
    </svg>
  );
}

// Shown under the name: when they were last active.
function presenceLabel(iso) {
  if (!iso) return "Offline";
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < ONLINE_WINDOW_MS) return "Active now";
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `Active ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Active ${hours}h ago`;
  return `Active ${Math.floor(hours / 24)}d ago`;
}

export default function ConversationPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const otherId = params.id;

  const quotePrompt = searchParams.get("prompt");
  const quoteAnswer = searchParams.get("answer");

  const [status, setStatus] = useState("loading");
  const [myId, setMyId] = useState(null);
  const [other, setOther] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [contactOpen, setContactOpen] = useState(false);
  const [incoming, setIncoming] = useState(false);
  const [exchanged, setExchanged] = useState(false);
  const [otherLastSeen, setOtherLastSeen] = useState(null);
  const [otherTyping, setOtherTyping] = useState(false);
  const autoOpened = useRef(false);
  const typingSentAt = useRef(0);

  const [mounted, setMounted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuStep, setMenuStep] = useState("menu");
  const [reason, setReason] = useState("");
  const [menuError, setMenuError] = useState("");
  const [busy, setBusy] = useState(false);

  const listRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    init();
  }, [otherId]);

  useEffect(() => {
    if (status !== "ready" || !myId) return;
    refreshAll(myId);
    const timer = setInterval(() => refreshAll(myId), 3000);
    return () => clearInterval(timer);
  }, [status, myId]);

  // Scroll only the message box, never the whole page.
  useEffect(() => {
    const box = listRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages, otherTyping]);

  async function refreshAll(me) {
    await Promise.all([loadMessages(me), checkExchange(), loadLive(me)]);
  }

  async function init() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("noUser");
      return;
    }
    const me = userData.user.id;

    const { data: likes } = await supabase
      .from("likes")
      .select("from_id, to_id")
      .or(
        `and(from_id.eq.${me},to_id.eq.${otherId}),and(from_id.eq.${otherId},to_id.eq.${me})`
      );

    const iLiked = (likes || []).some((l) => l.from_id === me && l.to_id === otherId);
    const likedMe = (likes || []).some((l) => l.from_id === otherId && l.to_id === me);
    if (!iLiked || !likedMe) {
      setStatus("notMatched");
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, name, photo_path")
      .eq("id", otherId)
      .maybeSingle();

    if (!profile) {
      setStatus("notMatched");
      return;
    }

    const photoUrl = await getPhotoUrl(profile.photo_path);
    setMyId(me);
    setOther({ ...profile, photoUrl });
    setStatus("ready");
  }

  // Reads the exchange state for this pair, so the bar always matches the real status.
  async function checkExchange() {
    const { data } = await supabase.rpc("get_exchange", { other: otherId });
    const info = data || {};

    const done = info.mine === "accepted" || info.theirs === "accepted";
    const waiting = info.theirs === "pending";

    setExchanged(done);
    setIncoming(waiting && !done);

    // Open the box once when a request arrives, so it's never missed.
    if (waiting && !done && !autoOpened.current) {
      autoOpened.current = true;
      setContactOpen(true);
    }
    if (done) {
      autoOpened.current = true;
    }
  }

  // Live status: when the other person was last active, and whether they're typing now.
  async function loadLive(me) {
    const { data: p } = await supabase
      .from("profiles")
      .select("last_seen")
      .eq("id", otherId)
      .maybeSingle();
    setOtherLastSeen(p?.last_seen || null);

    const { data: t } = await supabase
      .from("typing_status")
      .select("updated_at")
      .eq("from_id", otherId)
      .eq("to_id", me)
      .maybeSingle();
    setOtherTyping(!!t && Date.now() - new Date(t.updated_at).getTime() < TYPING_WINDOW_MS);
  }

  // Tells the other person you're typing. Throttled, and cleared when you stop.
  async function emitTyping(on) {
    if (!myId) return;
    if (on) {
      const now = Date.now();
      if (now - typingSentAt.current < TYPING_SEND_GAP_MS) return;
      typingSentAt.current = now;
      await supabase.from("typing_status").upsert(
        { from_id: myId, to_id: otherId, updated_at: new Date(now).toISOString() },
        { onConflict: "from_id,to_id" }
      );
    } else {
      if (typingSentAt.current === 0) return;
      typingSentAt.current = 0;
      await supabase
        .from("typing_status")
        .delete()
        .eq("from_id", myId)
        .eq("to_id", otherId);
    }
  }

  function onTextChange(value) {
    setText(value);
    emitTyping(value.trim().length > 0);
  }

  async function loadMessages(me) {
    const { data } = await supabase
      .from("messages")
      .select("*")
      .or(
        `and(from_id.eq.${me},to_id.eq.${otherId}),and(from_id.eq.${otherId},to_id.eq.${me})`
      )
      .order("created_at", { ascending: true });

    setMessages(data || []);

    // Opening the chat marks their messages as seen, which shows "Seen" on their side.
    await supabase
      .from("messages")
      .update({ read_at: new Date().toISOString() })
      .eq("to_id", me)
      .eq("from_id", otherId)
      .is("read_at", null);
  }

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;

    setSending(true);
    setError("");

    const quote =
      quotePrompt && quoteAnswer
        ? { prompt: quotePrompt, answer: quoteAnswer }
        : null;

    const { data, error: rpcError } = await supabase.rpc("send_message", {
      to_user: otherId,
      msg: body,
      prompt_quote: quote,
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
    emitTyping(false);
    // A reply quote applies to one message only, so remove it from the address.
    if (quotePrompt || quoteAnswer) {
      router.replace(`/chat/${otherId}`);
    }
    loadMessages(myId);
  }

  function openMenu() {
    setMenuOpen(true);
    setMenuStep("menu");
    setReason("");
    setMenuError("");
  }

  function closeMenu() {
    setMenuOpen(false);
    setMenuStep("menu");
    setReason("");
    setMenuError("");
  }

  // Normal unmatch: the chat, contacts and requests are deleted, and they can match again normally.
  async function doUnmatch() {
    setBusy(true);
    setMenuError("");

    const { error: unmatchError } = await supabase.rpc("unmatch", {
      other: otherId,
      keep_history: false,
    });

    setBusy(false);

    if (unmatchError) {
      setMenuError(unmatchError.message);
      return;
    }
    closeMenu();
    router.push("/chat");
  }

  // Report and block: keeps the chat as evidence and hides this person from you for 72 hours.
  async function doReport() {
    if (!reason) {
      setMenuError("Choose a reason first.");
      return;
    }
    setBusy(true);
    setMenuError("");

    const { error: blockError } = await supabase
      .from("blocks")
      .insert({ blocker_id: myId, blocked_id: otherId, reason });

    if (blockError) {
      setBusy(false);
      setMenuError(blockError.message);
      return;
    }

    const label = REASONS.find((r) => r.value === reason)?.label || reason;
    const { error: reportError } = await supabase
      .from("reports")
      .insert({ reporter_id: myId, reported_id: otherId, reason: label });

    if (reportError && reportError.code !== "23505") {
      setBusy(false);
      setMenuError(reportError.message);
      return;
    }

    const { error: endError } = await supabase.rpc("unmatch", {
      other: otherId,
      keep_history: true,
    });

    setBusy(false);

    if (endError) {
      setMenuError(endError.message);
      return;
    }
    closeMenu();
    router.push("/chat");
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

  if (status === "notMatched") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>You can only message people you've matched with.</p>
        <Link href="/matches" className="btn btn-primary">Back to matches</Link>
      </main>
    );
  }

  // The bar changes with the exchange state: request, incoming, or exchanged.
  let barLabel;
  let barStyle;
  if (incoming) {
    barLabel = `${other.name} wants to exchange contacts. Respond`;
    barStyle = { background: "linear-gradient(90deg, #f59e0b, #f97316)" };
  } else if (exchanged) {
    barLabel = contactOpen ? "Hide contact details" : "Contacts exchanged · tap to view";
    barStyle = { background: "linear-gradient(90deg, #16a34a, #22c55e)" };
  } else if (contactOpen) {
    barLabel = "Hide contact exchange";
    barStyle = { background: "linear-gradient(90deg, #0ea5e9, #14b8a6)" };
  } else {
    barLabel = "Wanna exchange contacts? Send request";
    barStyle = { background: "linear-gradient(90deg, #14b8a6, #0ea5e9)" };
  }

  // A waiting request always opens the box, so the bar never looks unresponsive.
  function onBarClick() {
    if (incoming) {
      setContactOpen(true);
    } else {
      setContactOpen((o) => !o);
    }
  }

  const online = !!otherLastSeen && Date.now() - new Date(otherLastSeen).getTime() < ONLINE_WINDOW_MS;

  // The last message you sent is the only one that shows "Seen" or "Sent".
  const myMessages = messages.filter((m) => m.from_id === myId);
  const lastMineId = myMessages.length ? myMessages[myMessages.length - 1].id : null;

  const menuPopup = (
    <div
      onClick={closeMenu}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 90,
        background: "rgba(20, 10, 30, 0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1.5rem",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#ffffff",
          color: "#2d1b2e",
          borderRadius: "1.5rem",
          padding: "1.25rem",
          width: "100%",
          maxWidth: "20rem",
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.35)",
          display: "flex",
          flexDirection: "column",
          gap: "0.75rem",
        }}
      >
        {menuStep === "menu" && (
          <>
            <p style={{ ...POPUP_TEXT, fontWeight: 700, fontSize: "1rem" }}>{other.name}</p>
            <button type="button" style={POPUP_BTN} onClick={() => setMenuStep("unmatch")}>
              Unmatch
            </button>
            <button
              type="button"
              style={{ ...POPUP_BTN, color: "#be123c" }}
              onClick={() => setMenuStep("report")}
            >
              Report and block
            </button>
            <button type="button" style={POPUP_QUIET} onClick={closeMenu}>
              Close
            </button>
          </>
        )}

        {menuStep === "unmatch" && (
          <>
            <p style={{ ...POPUP_TEXT, fontWeight: 700 }}>Unmatch {other.name}?</p>
            <p style={POPUP_TEXT}>
              The chat, contact exchange and requests will be deleted for both of you. You can match again later if you both like each other.
            </p>
            {menuError && <p style={POPUP_ERROR}>{menuError}</p>}
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button
                type="button"
                style={{ ...POPUP_BTN, flex: 1 }}
                onClick={() => {
                  setMenuError("");
                  setMenuStep("menu");
                }}
              >
                Back
              </button>
              <button
                type="button"
                style={{ ...POPUP_PRIMARY, flex: 1, opacity: busy ? 0.6 : 1 }}
                disabled={busy}
                onClick={doUnmatch}
              >
                {busy ? "Unmatching..." : "Confirm"}
              </button>
            </div>
          </>
        )}

        {menuStep === "report" && (
          <>
            <p style={{ ...POPUP_TEXT, fontWeight: 700 }}>Why are you reporting {other.name}?</p>
            <select style={POPUP_SELECT} value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Choose a reason</option>
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <p style={POPUP_MUTED}>
              Reporting also blocks {other.name}, ends your match, and hides them from your Browse for 72 hours. The chat is kept for review.
            </p>
            {menuError && <p style={POPUP_ERROR}>{menuError}</p>}
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button
                type="button"
                style={{ ...POPUP_BTN, flex: 1 }}
                onClick={() => {
                  setMenuError("");
                  setMenuStep("menu");
                }}
              >
                Back
              </button>
              <button
                type="button"
                style={{ ...POPUP_PRIMARY, flex: 1, opacity: !reason || busy ? 0.6 : 1 }}
                disabled={!reason || busy}
                onClick={doReport}
              >
                {busy ? "Sending..." : "Report and block"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <main className="fade-in mx-auto flex h-[calc(100dvh-13rem)] w-full max-w-2xl flex-col gap-3 overflow-hidden px-3 pt-3 md:h-[calc(100dvh-8.5rem)]">
      <div className="card relative flex shrink-0 items-center gap-3 p-3">
        <div className="relative shrink-0">
          {other.photoUrl ? (
            <img src={other.photoUrl} alt={other.name} className="h-10 w-10 rounded-full object-cover" />
          ) : (
            <div className="h-10 w-10 rounded-full bg-pink-100" />
          )}
          <span
            className="absolute bottom-0 right-0 h-3 w-3 rounded-full"
            style={{ background: online ? "#22c55e" : "#9ca3af", boxShadow: "0 0 0 2px #fff" }}
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold">{other.name}</h1>
          <p
            className="truncate text-xs font-semibold"
            style={{ color: otherTyping ? "var(--brand-dark)" : online ? "#16a34a" : "var(--muted)" }}
          >
            {otherTyping ? "typing..." : presenceLabel(otherLastSeen)}
          </p>
        </div>

        <button type="button" onClick={() => router.push("/chat")} className="btn btn-ghost btn-sm">
          Back
        </button>

        <button
          type="button"
          onClick={openMenu}
          aria-label="Menu"
          className="btn btn-ghost btn-sm"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </div>

      <div className="shrink-0">
        <button
          type="button"
          onClick={onBarClick}
          className="flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-bold text-white shadow-md transition hover:scale-[1.01]"
          style={barStyle}
        >
          {barLabel}
        </button>
        {contactOpen && (
          <div className="mt-2 max-h-56 overflow-y-auto">
            <ContactExchange myId={myId} otherId={otherId} otherName={other.name} />
          </div>
        )}
      </div>

      <section
        ref={listRef}
        className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-2xl p-3"
        style={{ background: LOVE_BACKDROP, border: "1px solid rgba(255, 143, 163, 0.25)" }}
      >
        <HeartsLayer />

        <div className="relative z-10 flex flex-col gap-3">
          {messages.length === 0 && !otherTyping && (
            <p className="my-auto text-center" style={{ color: "var(--muted)" }}>
              Say hello to {other.name}!
            </p>
          )}

          {messages.map((m) => {
            const mine = m.from_id === myId;
            return (
              <div key={m.id} className={`flex flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
                {mine ? (
                  <div
                    className="max-w-[75%] rounded-2xl px-4 py-2 text-sm shadow"
                    style={{ background: "linear-gradient(90deg, var(--brand), #ff758f)", color: "#fff" }}
                  >
                    {m.reply_to && (
                      <div
                        className="mb-1 rounded-xl px-2 py-1 text-[11px]"
                        style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}
                      >
                        <p className="font-semibold">You replied to their prompt</p>
                        <p className="truncate">“{m.reply_to.answer}”</p>
                      </div>
                    )}
                    {m.body}
                  </div>
                ) : (
                  <div className="chat-bubble-them max-w-[75%] rounded-2xl px-4 py-2 text-sm shadow">
                    {m.reply_to && (
                      <div className="chat-quote-them mb-1 rounded-xl px-2 py-1 text-[11px]">
                        <p className="font-semibold">Replied to your prompt</p>
                        <p className="truncate">“{m.reply_to.answer}”</p>
                      </div>
                    )}
                    {m.body}
                  </div>
                )}

                {mine && m.id === lastMineId && (
                  <p className="text-[11px] font-semibold" style={{ color: "var(--muted)" }}>
                    {m.read_at ? "Seen" : "Sent"}
                  </p>
                )}
              </div>
            );
          })}

          {otherTyping && (
            <div className="flex justify-start">
              <div className="chat-bubble-them flex items-center rounded-2xl px-4 py-3 shadow">
                <span className="typing-dots" aria-label={`${other.name} is typing`}>
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {error && (
        <p className="shrink-0 rounded-full bg-rose-50 px-4 py-2 text-center text-sm text-rose-600">
          {error}
        </p>
      )}

      {quotePrompt && quoteAnswer && (
        <div className="flex shrink-0 items-start justify-between gap-2 rounded-2xl bg-pink-50 p-3 text-xs">
          <div className="min-w-0">
            <p className="font-semibold" style={{ color: "var(--muted)" }}>
              Replying to: {quotePrompt}
            </p>
            <p className="truncate" style={{ color: "var(--ink)" }}>
              {quoteAnswer}
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.replace(`/chat/${otherId}`)}
            className="shrink-0 font-bold"
            style={{ color: "var(--brand-dark)" }}
          >
            ×
          </button>
        </div>
      )}

      <form onSubmit={send} className="flex shrink-0 gap-2 rounded-2xl border bg-white p-3 shadow-lg">
        <input
          className="field"
          placeholder={quotePrompt ? "Write your reply" : "Type a message"}
          maxLength={500}
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          onBlur={() => emitTyping(false)}
        />
        <button type="submit" disabled={sending} className="btn btn-primary btn-sm">
          {sending ? "..." : "Send"}
        </button>
      </form>

      {mounted && menuOpen && createPortal(menuPopup, document.body)}
    </main>
  );
}
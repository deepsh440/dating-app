"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import { getPhotoUrl } from "../../../lib/photos";
import SafetyMenu from "../../../components/SafetyMenu";
import ContactExchange from "../../../components/ContactExchange";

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
  const [menuOpen, setMenuOpen] = useState(false);
  const [unmatching, setUnmatching] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    init();
  }, [otherId]);

  useEffect(() => {
    if (status !== "ready" || !myId) return;
    loadMessages(myId);
    const timer = setInterval(() => loadMessages(myId), 3000);
    return () => clearInterval(timer);
  }, [status, myId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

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

  async function loadMessages(me) {
    const { data } = await supabase
      .from("messages")
      .select("*")
      .or(
        `and(from_id.eq.${me},to_id.eq.${otherId}),and(from_id.eq.${otherId},to_id.eq.${me})`
      )
      .order("created_at", { ascending: true });

    setMessages(data || []);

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
    loadMessages(myId);
  }

  async function unmatch() {
    const ok = window.confirm(
      `Unmatch ${other.name}? You'll both lose this match, the chat, and any contact exchange. This can't be undone.`
    );
    if (!ok) return;

    setUnmatching(true);
    setError("");

    const { error: unmatchError } = await supabase.rpc("unmatch", { other: otherId });

    setUnmatching(false);

    if (unmatchError) {
      setError(unmatchError.message);
      return;
    }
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

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-4 px-3 py-4">
      <div className="card relative flex items-center gap-3 p-3">
        <button type="button" onClick={() => router.push("/chat")} className="btn btn-ghost btn-sm">
          Back
        </button>
        {other.photoUrl && (
          <img src={other.photoUrl} alt={other.name} className="h-10 w-10 shrink-0 rounded-full object-cover" />
        )}
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{other.name}</h1>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="More options"
          className="btn btn-ghost btn-sm"
        >
          ⋯
        </button>

        {menuOpen && (
          <div className="absolute right-3 top-full z-30 mt-2 flex flex-col gap-1 rounded-2xl bg-white p-2 shadow-xl">
            <button
              type="button"
              onClick={unmatch}
              disabled={unmatching}
              className="rounded-xl px-4 py-2 text-left text-sm font-semibold text-rose-600 hover:bg-rose-50"
            >
              {unmatching ? "Unmatching..." : "Unmatch"}
            </button>
          </div>
        )}
      </div>

      <div className="card p-3">
        <SafetyMenu
          otherId={otherId}
          otherName={other.name}
          myId={myId}
          onDone={() => router.push("/chat")}
        />
      </div>

      <ContactExchange myId={myId} otherId={otherId} otherName={other.name} />

      <section className="flex flex-col gap-3">
        {messages.length === 0 && (
          <p className="text-center" style={{ color: "var(--muted)" }}>
            Say hello to {other.name}!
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
                {m.reply_to && (
                  <div
                    className="mb-1 rounded-xl px-2 py-1 text-[11px]"
                    style={{
                      background: mine ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.7)",
                      color: mine ? "#fff" : "var(--muted)",
                    }}
                  >
                    <p className="font-semibold">
                      {mine ? "You replied to their prompt" : "Replied to your prompt"}
                    </p>
                    <p className="truncate">“{m.reply_to.answer}”</p>
                  </div>
                )}
                {m.body}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </section>

      {error && (
        <p className="rounded-full bg-rose-50 px-4 py-2 text-center text-sm text-rose-600">
          {error}
        </p>
      )}

      {quotePrompt && quoteAnswer && (
        <div className="flex items-start justify-between gap-2 rounded-2xl bg-pink-50 p-3 text-xs">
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

      <form onSubmit={send} className="flex gap-2 rounded-2xl border bg-white p-3 shadow-lg">
        <input
          className="field"
          placeholder={quotePrompt ? "Write your reply" : "Type a message"}
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={sending} className="btn btn-primary btn-sm">
          {sending ? "..." : "Send"}
        </button>
      </form>
    </main>
  );
}
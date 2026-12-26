"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import { getPhotoUrl } from "../../../lib/photos";
import SafetyMenu from "../../../components/SafetyMenu";
import ContactExchange from "../../../components/ContactExchange";

export default function ConversationPage() {
  const params = useParams();
  const router = useRouter();
  const otherId = params.id;
  const [status, setStatus] = useState("loading");
  const [myId, setMyId] = useState(null);
  const [other, setOther] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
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

    const { data, error: rpcError } = await supabase.rpc("send_message", {
      to_user: otherId,
      msg: body,
      prompt_quote: null,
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
      <div className="card flex items-center gap-3 p-3">
        <button type="button" onClick={() => router.push("/chat")} className="btn btn-ghost btn-sm">
          Back
        </button>
        {other.photoUrl && (
          <img src={other.photoUrl} alt={other.name} className="h-10 w-10 shrink-0 rounded-full object-cover" />
        )}
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{other.name}</h1>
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

      <form onSubmit={send} className="flex gap-2 rounded-2xl border bg-white p-3 shadow-lg">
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
    </main>
  );
}
"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export default function ContactExchange({ myId, otherId, otherName }) {
  const [request, setRequest] = useState(null);
  const [shared, setShared] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!myId || !otherId) return;
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [myId, otherId]);

  async function load() {
    const { data: rows } = await supabase
      .from("contact_requests")
      .select("requester_id, target_id, status")
      .or(
        `and(requester_id.eq.${myId},target_id.eq.${otherId}),and(requester_id.eq.${otherId},target_id.eq.${myId})`
      );

    const mine = (rows || []).find((r) => r.requester_id === myId);
    const theirs = (rows || []).find((r) => r.requester_id === otherId);
    setRequest({ mine: mine || null, theirs: theirs || null });

    if ((mine && mine.status === "accepted") || (theirs && theirs.status === "accepted")) {
      const { data: contact } = await supabase.rpc("get_shared_contact", { other: otherId });
      setShared(contact || null);
    } else {
      setShared(null);
    }
  }

  async function sendRequest() {
    setBusy(true);
    setMessage("");
    const { error } = await supabase
      .from("contact_requests")
      .upsert(
        { requester_id: myId, target_id: otherId, status: "pending" },
        { onConflict: "requester_id,target_id" }
      );
    setBusy(false);
    if (error) setMessage(error.message);
    load();
  }

  async function respond(status) {
    setBusy(true);
    setMessage("");
    const { error } = await supabase
      .from("contact_requests")
      .update({ status })
      .eq("requester_id", otherId)
      .eq("target_id", myId);
    setBusy(false);
    if (error) setMessage(error.message);
    load();
  }

  if (!request) return null;

  const { mine, theirs } = request;

  if (shared) {
    return (
      <div className="rounded-2xl bg-pink-50 p-3 text-center text-sm" style={{ color: "var(--ink)" }}>
        <p className="font-bold">Contact exchanged</p>
        <p className="mt-1 break-all font-semibold text-pink-600">{shared}</p>
      </div>
    );
  }

  if (theirs && theirs.status === "pending") {
    return (
      <div className="flex flex-col gap-2 rounded-2xl bg-pink-50 p-3 text-center text-sm" style={{ color: "var(--ink)" }}>
        <p>{otherName} wants to exchange contacts.</p>
        <div className="flex justify-center gap-2">
          <button onClick={() => respond("accepted")} disabled={busy} className="btn btn-primary btn-sm">
            Accept
          </button>
          <button onClick={() => respond("declined")} disabled={busy} className="btn btn-ghost btn-sm">
            Decline
          </button>
        </div>
        {message && <p className="text-rose-600">{message}</p>}
      </div>
    );
  }

  if (mine && mine.status === "pending") {
    return (
      <div className="rounded-2xl bg-pink-50 p-3 text-center text-sm" style={{ color: "var(--muted)" }}>
        Waiting for {otherName} to accept your contact request.
      </div>
    );
  }

  if (mine && mine.status === "declined") {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl bg-pink-50 p-3 text-center text-sm" style={{ color: "var(--muted)" }}>
        <p>Your last contact request wasn't accepted.</p>
        <button onClick={sendRequest} disabled={busy} className="btn btn-ghost btn-sm">
          Ask again later
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl bg-pink-50 p-3 text-center text-sm" style={{ color: "var(--muted)" }}>
      <p>Want to exchange contacts? They'll decide whether to accept.</p>
      <button onClick={sendRequest} disabled={busy} className="btn btn-primary btn-sm">
        Request contact exchange
      </button>
      {message && <p className="text-rose-600">{message}</p>}
    </div>
  );
}
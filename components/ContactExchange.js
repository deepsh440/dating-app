"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const BOX = "flex flex-col items-center gap-2 rounded-2xl bg-pink-50 p-3 text-center text-sm";
const MUTED = { color: "var(--muted)" };
const INK = { color: "var(--ink)" };
const NUMBER_HINT = "Enter a valid 10-digit mobile number, such as 9876543210.";

// Accepts 10 digits starting with 6-9. Spaces, dashes and +91 or 0 prefixes are removed.
function normalizeMobile(raw) {
  let v = (raw || "").replace(/[^0-9+]/g, "");
  if (v.startsWith("+91")) v = v.slice(3);
  else if (v.startsWith("0") && v.length === 11) v = v.slice(1);
  return /^[6-9]\d{9}$/.test(v) ? v : null;
}

function reasonText(reason, name) {
  if (reason === "incoming") return `${name} already sent you a request. Respond to it first.`;
  if (reason === "already") return "You're already exchanging contacts.";
  if (reason === "waiting") return "Your request is already waiting for their answer.";
  return "Something went wrong. Please try again.";
}

export default function ContactExchange({ myId, otherId, otherName }) {
  const [info, setInfo] = useState(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!myId || !otherId) return;
    load();
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [myId, otherId]);

  async function load() {
    const { data, error } = await supabase.rpc("get_exchange", { other: otherId });
    if (error) {
      setMessage(error.message);
      return;
    }
    setInfo(data || {});
  }

  // Checks the number here first, then saves it. Returns true when saved.
  async function saveContact() {
    const number = normalizeMobile(draft);
    if (!number) {
      setMessage(NUMBER_HINT);
      return false;
    }
    const { error } = await supabase.rpc("save_exchange_contact", {
      other: otherId,
      my_contact: number,
    });
    if (error) {
      setMessage(error.message);
      return false;
    }
    setDraft("");
    setEditing(false);
    return true;
  }

  async function sendRequest() {
    setBusy(true);
    setMessage("");

    if (!info?.myContact || editing) {
      const saved = await saveContact();
      if (!saved) {
        setBusy(false);
        return;
      }
    }

    const { data, error } = await supabase.rpc("send_contact_request", {
      target_user: otherId,
    });
    setBusy(false);

    if (error) {
      setMessage(error.message);
      return;
    }
    if (data && data.ok === false) {
      setMessage(reasonText(data.reason, otherName));
      return;
    }
    await load();
  }

  // Accept saves a number first if needed. Decline never needs one.
  async function respond(accept) {
    setBusy(true);
    setMessage("");

    if (accept && (!info?.myContact || editing)) {
      const saved = await saveContact();
      if (!saved) {
        setBusy(false);
        return;
      }
    }

    const { error } = await supabase.rpc("respond_contact_request", {
      requester_user: otherId,
      accept_it: accept,
    });
    setBusy(false);

    if (error) {
      setMessage(error.message);
      return;
    }
    await load();
  }

  function startEditing() {
    setDraft(info?.myContact || "");
    setEditing(true);
    setMessage("");
  }

  if (!info) return null;

  const { mine, theirs, myContact, theirContact } = info;
  const needsContact = !myContact || editing;
  const notice = message ? <p className="text-rose-600">{message}</p> : null;

  const numberInput = (
    <input
      className="field"
      type="tel"
      inputMode="numeric"
      placeholder="10-digit mobile number"
      maxLength={16}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
    />
  );

  if (mine === "accepted" || theirs === "accepted") {
    return (
      <div className={BOX} style={INK}>
        <p className="font-bold">Contacts exchanged</p>
        <p className="break-all font-semibold text-pink-600">
          {theirContact || "Their number is not available yet"}
        </p>
        <p style={MUTED}>Your number: {myContact}</p>
      </div>
    );
  }

  if (theirs === "pending") {
    return (
      <div className={BOX} style={INK}>
        <p>{otherName} wants to exchange contacts with you.</p>
        <p style={MUTED}>Their number stays hidden until you accept.</p>

        {needsContact ? (
          <>
            <p style={MUTED}>To accept, add your mobile number. It's shared only once you both agree.</p>
            {numberInput}
          </>
        ) : (
          <p style={MUTED}>Your number: {myContact}</p>
        )}

        <div className="flex w-full flex-col gap-2">
          <button
            type="button"
            onClick={() => respond(true)}
            disabled={busy}
            className="btn btn-primary btn-sm w-full"
          >
            {busy ? "Saving..." : needsContact ? "Accept and share mine" : "Accept"}
          </button>
          <button
            type="button"
            onClick={() => respond(false)}
            disabled={busy}
            className="btn btn-ghost btn-sm w-full"
          >
            Decline
          </button>
          {!needsContact && (
            <button type="button" onClick={startEditing} className="btn btn-ghost btn-sm w-full">
              Change number
            </button>
          )}
          {editing && (
            <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost btn-sm w-full">
              Cancel
            </button>
          )}
        </div>
        {notice}
      </div>
    );
  }

  if (mine === "pending") {
    return (
      <div className={BOX} style={MUTED}>
        <p>Waiting for {otherName} to accept.</p>
        <p style={INK}>Your number: {myContact}</p>
        <p>Their number is shown here after they accept. Requests expire after 48 hours.</p>
        {notice}
      </div>
    );
  }

  if (mine === "declined") {
    return (
      <div className={BOX} style={MUTED}>
        <p>{otherName} isn't ready to exchange contacts right now.</p>
        <p className="text-xs">You can ask again after 7 days.</p>
        <button
          type="button"
          onClick={sendRequest}
          disabled={busy}
          className="btn btn-ghost btn-sm"
        >
          Ask again
        </button>
        {notice}
      </div>
    );
  }

  // Covers no request yet, and an earlier request that has expired.
  return (
    <div className={BOX} style={INK}>
      <p>Want to exchange contacts with {otherName}?</p>

      {needsContact ? (
        <>
          <p style={MUTED}>Enter your mobile number. It's shared only after they accept.</p>
          {numberInput}
          <button
            type="button"
            onClick={sendRequest}
            disabled={busy}
            className="btn btn-primary btn-sm w-full"
          >
            {busy ? "Sending..." : "Send request with mine"}
          </button>
          {editing && (
            <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost btn-sm">
              Cancel
            </button>
          )}
        </>
      ) : (
        <>
          <p style={MUTED}>Your number: {myContact}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={sendRequest}
              disabled={busy}
              className="btn btn-primary btn-sm"
            >
              Send request
            </button>
            <button type="button" onClick={startEditing} className="btn btn-ghost btn-sm">
              Change number
            </button>
          </div>
        </>
      )}
      {notice}
    </div>
  );
}
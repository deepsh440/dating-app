"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export default function ContactExchange({ myId, otherId, otherName }) {
  const [exchange, setExchange] = useState(null);
  const [myContact, setMyContact] = useState("");
  const [inputContact, setInputContact] = useState("");
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!myId || !otherId) return;
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [myId, otherId]);

  async function load() {
    const { data } = await supabase.rpc("get_exchange", { other: otherId });
    setExchange(data || { status: "none" });

    const { data: mine } = await supabase
      .from("exchange_contacts")
      .select("contact")
      .eq("owner_id", myId)
      .eq("other_id", otherId)
      .maybeSingle();
    setMyContact(mine?.contact || "");
  }

  async function saveMyContact() {
    const value = inputContact.trim();
    if (value.length < 2) {
      setMessage("Enter your contact, such as an Instagram handle.");
      return false;
    }
    const { error } = await supabase
      .from("exchange_contacts")
      .upsert(
        { owner_id: myId, other_id: otherId, contact: value, updated_at: new Date().toISOString() },
        { onConflict: "owner_id,other_id" }
      );
    if (error) {
      setMessage(error.message);
      return false;
    }
    setMyContact(value);
    setInputContact("");
    setEditing(false);
    return true;
  }

  async function sendRequest() {
    setBusy(true);
    setMessage("");
    if (!myContact) {
      const ok = await saveMyContact();
      if (!ok) {
        setBusy(false);
        return;
      }
    }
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

  async function accept() {
    setBusy(true);
    setMessage("");
    if (!myContact) {
      const ok = await saveMyContact();
      if (!ok) {
        setBusy(false);
        return;
      }
    }
    const { error } = await supabase
      .from("contact_requests")
      .update({ status: "accepted" })
      .eq("requester_id", otherId)
      .eq("target_id", myId);
    setBusy(false);
    if (error) setMessage(error.message);
    load();
  }

  async function decline() {
    setBusy(true);
    setMessage("");
    const { error } = await supabase
      .from("contact_requests")
      .update({ status: "declined" })
      .eq("requester_id", otherId)
      .eq("target_id", myId);
    setBusy(false);
    if (error) setMessage(error.message);
    load();
  }

  if (!exchange) return null;

  const status = exchange.status;
  const iAmRequester = exchange.iAmRequester;

  const box = "flex flex-col items-center gap-2 rounded-2xl bg-pink-50 p-3 text-center text-sm";
  const muted = { color: "var(--muted)" };
  const ink = { color: "var(--ink)" };

  // A plain function, not a component, so the input keeps focus while typing.
  function contactForm(label, onSubmit, submitText) {
    return (
      <div className="flex w-full flex-col gap-2">
        <p style={ink}>{label}</p>
        <input
          className="field"
          placeholder="e.g. @yourhandle"
          maxLength={100}
          value={inputContact}
          onChange={(e) => setInputContact(e.target.value)}
        />
        <button onClick={onSubmit} disabled={busy} className="btn btn-primary btn-sm">
          {submitText}
        </button>
      </div>
    );
  }

  if (status === "accepted") {
    return (
      <div className={box} style={ink}>
        <p className="font-bold">Contacts exchanged</p>
        <p className="break-all font-semibold text-pink-600">{exchange.shared || "Contact not shared yet"}</p>
        <p style={muted}>Your contact: {myContact}</p>
        {message && <p className="text-rose-600">{message}</p>}
      </div>
    );
  }

  if (status === "pending" && iAmRequester) {
    return (
      <div className={box} style={muted}>
        <p>Waiting for {otherName} to accept.</p>
        <p style={ink}>Your contact: {myContact || "not set"}</p>
        <p>Their contact is shown here after they accept.</p>
        {message && <p className="text-rose-600">{message}</p>}
      </div>
    );
  }

  if (status === "pending" && !iAmRequester) {
    if (!myContact || editing) {
      return (
        <div className={box}>
          <p style={ink}>{otherName} wants to exchange contacts.</p>
          <p style={muted}>Enter your contact to accept. It's shared only once you both agree.</p>
          {contactForm("Your contact", accept, "Accept and share mine")}
          {message && <p className="text-rose-600">{message}</p>}
        </div>
      );
    }
    return (
      <div className={box} style={ink}>
        <p>{otherName} wants to exchange contacts.</p>
        <p style={muted}>Your contact: {myContact}</p>
        <div className="flex justify-center gap-2">
          <button onClick={accept} disabled={busy} className="btn btn-primary btn-sm">Accept</button>
          <button onClick={decline} disabled={busy} className="btn btn-ghost btn-sm">Decline</button>
          <button onClick={() => setEditing(true)} className="btn btn-ghost btn-sm">Change contact</button>
        </div>
        {message && <p className="text-rose-600">{message}</p>}
      </div>
    );
  }

  if (status === "declined" && iAmRequester) {
    return (
      <div className={box} style={muted}>
        <p>{otherName} isn't ready to exchange contacts right now.</p>
      </div>
    );
  }

  if (!myContact || editing) {
    return (
      <div className={box}>
        <p style={ink}>Want to exchange contacts with {otherName}?</p>
        <p style={muted}>Enter your contact. It's shared only after they accept.</p>
        {contactForm("Your contact", sendRequest, "Send request with mine")}
        {message && <p className="text-rose-600">{message}</p>}
      </div>
    );
  }

  return (
    <div className={box} style={ink}>
      <p>Want to exchange contacts with {otherName}?</p>
      <p style={muted}>Your contact: {myContact}</p>
      <div className="flex justify-center gap-2">
        <button onClick={sendRequest} disabled={busy} className="btn btn-primary btn-sm">Send request</button>
        <button onClick={() => setEditing(true)} className="btn btn-ghost btn-sm">Change contact</button>
      </div>
      {message && <p className="text-rose-600">{message}</p>}
    </div>
  );
}
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

function Shell({ title, children }) {
  return (
    <main className="fade-in mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 p-6">
      <div className="card flex w-full flex-col items-center gap-5 text-center">
        <h1 className="brand-text text-3xl font-extrabold">{title}</h1>
        {children}
      </div>
    </main>
  );
}

async function authHeader() {
  const { data } = await supabase.auth.getSession();
  return data.session ? `Bearer ${data.session.access_token}` : null;
}

export default function VerifyPage() {
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("noUser");
      return;
    }

    const { data: p } = await supabase
      .from("profiles")
      .select("gender, photo_path, verified")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (!p || !p.gender) {
      setStatus("notComplete");
      return;
    }
    if (p.verified) {
      setStatus("approved");
      return;
    }
    if (!p.photo_path) {
      setStatus("notComplete");
      return;
    }
    setStatus("ready");
  }

  async function startVerification() {
    setBusy(true);
    setMessage("");
    const auth = await authHeader();
    const response = await fetch("/api/verify/start", {
      method: "POST",
      headers: { Authorization: auth },
    });
    const data = await response.json();
    setBusy(false);

    if (!response.ok || !data.url) {
      setMessage(data.error || "Could not start verification.");
      return;
    }
    setLink(data.url);
    window.open(data.url, "_blank");
  }

  async function checkResult() {
    setBusy(true);
    setMessage("");
    const auth = await authHeader();
    const response = await fetch("/api/verify/status", {
      method: "POST",
      headers: { Authorization: auth },
    });
    const data = await response.json();
    setBusy(false);

    if (data.verified) {
      setStatus("approved");
      return;
    }
    setMessage(data.message || `Result so far: ${data.status}. Finish the check on your phone, then try again.`);
  }

  if (status === "loading") {
    return <Shell title="Verify it's you"><p>Loading...</p></Shell>;
  }

  if (status === "noUser") {
    return (
      <Shell title="Verify it's you">
        <p>You need to sign up first.</p>
        <Link href="/signup" className="btn btn-primary">Go to signup</Link>
      </Shell>
    );
  }

  if (status === "notComplete") {
    return (
      <Shell title="Finish your profile">
        <p>Complete your profile and add a photo first.</p>
        <Link href="/onboarding" className="btn btn-primary">Complete profile</Link>
      </Shell>
    );
  }

  if (status === "approved") {
    return (
      <Shell title="You're verified ✓">
        <p>Your profile has a verified badge. You can browse, like, and chat.</p>
        <Link href="/browse" className="btn btn-primary">Start browsing</Link>
      </Shell>
    );
  }

  return (
    <Shell title="Verify it's you">
      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Press Start. A secure page opens, where a short selfie check is done on your phone.
        When you finish, come back here and press Check my result.
      </p>

      <button onClick={startVerification} disabled={busy} className="btn btn-primary">
        {busy ? "Starting..." : "Start verification"}
      </button>

      {link && (
        <a href={link} target="_blank" rel="noreferrer" className="text-sm underline">
          Open the verification link again
        </a>
      )}

      <button onClick={checkResult} disabled={busy} className="btn btn-ghost">
        Check my result
      </button>

      {message && (
        <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
          {message}
        </p>
      )}
    </Shell>
  );
}